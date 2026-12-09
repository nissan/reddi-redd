import "server-only";
import { randomUUID } from "node:crypto";
import { answerMessages, checkModelComponents, modelPrompt, parseModelReply, ruleAnswer, type ConciergeAnswer } from "../../src/a2ui/concierge.ts";
import { buildView, type BriefView } from "../../src/view.ts";
import { recordedView } from "./recordings.ts";
import { store } from "./store.ts";

/** Free models only: the concierge never spends (devnet/free-model boundary). */
const DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
const TIMEOUT_MS = 20_000;

export type Target = { recorded: string } | { run: string };

/** The brief, loaded by the server. The page's copy is never trusted. */
export async function loadView(target: Target): Promise<BriefView | null> {
  if ("recorded" in target) return recordedView(target.recorded);
  if (!/^[0-9a-f-]{36}$/.test(target.run)) return null;
  const run = await store().get(target.run);
  return run?.brief ? buildView(run.brief) : null;
}

/** Model calls per minute across this instance; past it, the rules answer. */
const window: number[] = [];
function allowModelCall(): boolean {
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

async function callModel(question: string, view: BriefView, model: string, key: string): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: ctrl.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "X-Title": "Reddi-REDD concierge" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: modelPrompt(view) },
          { role: "user", content: question },
        ],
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

/** Answer a question: the model composes if it can and its answer passes every check; otherwise fixed rules do. */
export async function ask(question: string, view: BriefView): Promise<ConciergeAnswer> {
  const surfaceId = `answer-${randomUUID().slice(0, 8)}`;
  const { model, key, modelReady } = conciergeConfig();
  const rules = (fallbackReason: string) => answerMessages(surfaceId, question, ruleAnswer(question, view), view, { source: "rules", fallbackReason });
  if (!modelReady) return rules(key ? "the configured model is not a free model" : "no model is configured on this deployment");
  if (!allowModelCall()) return rules("the model is busy; try again in a minute");
  let reply: string;
  try {
    reply = await callModel(question, view, model, key);
  } catch (e) {
    return rules(`the model call failed (${e instanceof Error ? e.message : String(e)})`);
  }
  const checked = checkModelComponents(parseModelReply(reply), view);
  if (!checked.ok) return rules(`the model's answer failed the checks: ${checked.reasons.slice(0, 3).join("; ")}`);
  return answerMessages(surfaceId, question, checked.components, view, { source: "model", model });
}
