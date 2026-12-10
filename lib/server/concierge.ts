import "server-only";
import { randomUUID } from "node:crypto";
import { answerMessages, checkModelComponents, declineComponents, declineReason, followUpsFor, modelPrompt, parseDecline, parseModelReply, repairPrompt, ruleReply, scopeOf, type ConciergeAnswer } from "../../src/a2ui/concierge.ts";
import { buildView, type BriefView } from "../../src/view.ts";
import { recordedView } from "./recordings.ts";
import { withFollowUps } from "../../src/deeper.ts";
import { store } from "./store.ts";

/** Free models only: the concierge never spends (devnet/free-model boundary). */
const DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
const TIMEOUT_MS = 20_000;
/** The route allows 30 s; a repair turn starts only if it can finish inside this. */
const BUDGET_MS = 27_000;
const MIN_REPAIR_MS = 8_000;

export type Turn = { role: "system" | "user" | "assistant"; content: string };

export type Target = { recorded: string } | { run: string };

/** The brief, loaded by the server. The page's copy is never trusted. */
export async function loadView(target: Target): Promise<BriefView | null> {
  if ("recorded" in target) return recordedView(target.recorded);
  if (!/^[0-9a-f-]{36}$/.test(target.run)) return null;
  const run = await store().get(target.run);
  // Paid Go deeper follow-ups (#144) join the view as sections of their own.
  return run?.brief ? buildView(withFollowUps(run.brief, run.deeper)) : null;
}

/** Model calls per minute across this instance; past it, the rules answer. */
const window: number[] = [];
export function allowModelCall(): boolean {
  const now = Date.now();
  while (window.length && now - window[0]! > 60_000) window.shift();
  if (window.length >= Number(process.env.REDD_CONCIERGE_PER_MINUTE ?? "10")) return false;
  window.push(now);
  return true;
}

export function conciergeConfig() {
  const model = process.env.REDD_CONCIERGE_MODEL || DEFAULT_MODEL;
  const key = process.env.OPENROUTER_API_KEY ?? "";
  return { model, key, modelReady: Boolean(key) && model.endsWith(":free") };
}

export async function callModel(messages: Turn[], model: string, key: string, timeoutMs = TIMEOUT_MS, maxTokens = 1200): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: ctrl.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "X-Title": "Reddi-REDD concierge" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages,
      }),
    });
    if (!res.ok) throw new Error(`model HTTP ${res.status}`);
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = body.choices?.[0]?.message?.content;
    if (!text) throw new Error("model returned no content");
    return text;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Answer a question: the model composes if it can and its answer passes every check; otherwise
 * fixed rules do. Questions the brief's evidence cannot support are declined, plainly, with
 * questions it can answer (#136); known out-of-scope ones never reach the model.
 */
export async function ask(question: string, view: BriefView): Promise<ConciergeAnswer> {
  const surfaceId = `answer-${randomUUID().slice(0, 8)}`;
  const scope = scopeOf(question, view);
  if (scope.kind === "out") {
    return answerMessages(surfaceId, question, declineComponents(scope.missing), view, { source: "rules", declined: scope.missing, followUps: scope.followUps });
  }
  const { model, key, modelReady } = conciergeConfig();
  // Going deeper reads the whole stored section; a model could only show less of it.
  if (scope.kind === "deeper") return answerMessages(surfaceId, question, ruleReply(question, view).components, view, { source: "rules" });
  const rules = (fallbackReason: string) => {
    const r = ruleReply(question, view);
    return answerMessages(surfaceId, question, r.components, view, { source: "rules", fallbackReason, ...(r.declined ? { declined: r.declined, followUps: r.followUps } : {}) });
  };
  const declinedByModel = (reply: string) => {
    const reason = parseDecline(reply);
    if (reason === undefined) return undefined;
    const missing = declineReason(reason, view);
    return answerMessages(surfaceId, question, declineComponents(missing), view, { source: "model", model, declined: missing, followUps: followUpsFor(question) });
  };
  if (!modelReady) return rules(key ? "the configured model is not a free model" : "no model is configured on this deployment");
  if (!allowModelCall()) return rules("the model is busy; try again in a minute");
  const started = Date.now();
  const turns: Turn[] = [
    { role: "system", content: modelPrompt(view) },
    { role: "user", content: question },
  ];
  let reply: string;
  try {
    reply = await callModel(turns, model, key);
  } catch (e) {
    return rules(`the model call failed (${e instanceof Error ? e.message : String(e)})`);
  }
  const declined = declinedByModel(reply);
  if (declined) return declined;
  let checked = checkModelComponents(parseModelReply(reply), view);
  // One repair turn: the model sees exactly which checks failed. Its second answer faces the same checks.
  const left = BUDGET_MS - (Date.now() - started);
  if (!checked.ok && left >= MIN_REPAIR_MS) {
    try {
      const second = await callModel([...turns, { role: "assistant", content: reply }, { role: "user", content: repairPrompt(checked.reasons) }], model, key, Math.min(TIMEOUT_MS, left));
      const declinedSecond = declinedByModel(second);
      if (declinedSecond) return declinedSecond;
      checked = checkModelComponents(parseModelReply(second), view);
    } catch {
      // keep the first answer's reasons
    }
  }
  if (!checked.ok) return rules(`the model's answer failed the checks: ${checked.reasons.slice(0, 3).join("; ")}`);
  return answerMessages(surfaceId, question, checked.components, view, { source: "model", model });
}
