/**
 * Model-backed specialists, each a paid RAP provider called from one Budget.
 * The specialist sees only its evidence pack (as data) and must answer with
 * findings whose claims the orchestrator then checks. Output that is not valid
 * JSON becomes no findings plus a visible note, never free text in the brief.
 */
import { specialistObservation } from "../verify/keys.ts";
import { sanitizeUpstreamText, type Finding } from "../claims.ts";
import { redact } from "../events.ts";
import type { ConfirmedAsset, EvidencePack } from "../evidence/types.ts";
import type { ComposerInput, ComposerOutput, Specialists } from "../run.ts";
import type { BudgetSession, PaidCall } from "../rap/budget.ts";

// Ask generously: the free devnet models reason before they answer, and the
// reasoning counts against max_tokens. A provider clamps this to its own
// maxOutputTokens and charges only what was used.
const MAX_TOKENS = { market: 16000, liquidity: 16000, safety: 16000, composer: 8000 } as const;

export function packMessage(asset: ConfirmedAsset, pack: EvidencePack): string {
  return JSON.stringify({
    role: pack.role,
    asset: { mint: asset.mint, name: sanitizeUpstreamText(asset.name).text, symbol: sanitizeUpstreamText(asset.symbol).text },
    // Control-key observations (#111) go in compact form; see specialistObservation.
    observations: pack.observations
      .map((o) => specialistObservation({ id: o.id, metric: o.metric, unit: o.unit, value: o.value, coverage: o.coverage, ...(o.note ? { note: o.note } : {}) }))
      .filter((o) => o !== null),
  });
}

/** The assistant text of an OpenAI-compatible completion. */
export function completionText(body: string): string {
  const parsed = JSON.parse(body) as { choices?: Array<{ message?: { content?: unknown } }> };
  const content = parsed.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

/**
 * Parse `{"findings":[...]}` from model text. Tolerates a ```json fence, a
 * <think>…</think> block and words around the object; anything else is
 * rejected, never repaired.
 */
export function parseFindings(text: string): Finding[] | undefined {
  const unthought = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const start = unthought.indexOf("{");
  const end = unthought.lastIndexOf("}");
  if (start < 0 || end < start) return undefined;
  const raw = unthought.slice(start, end + 1);
  try {
    const obj = JSON.parse(raw) as { findings?: unknown };
    if (!Array.isArray(obj.findings)) return undefined;
    const out: Finding[] = [];
    for (const f of obj.findings) {
      const t = (f as { text?: unknown }).text;
      const claims = (f as { claims?: unknown }).claims;
      if (typeof t !== "string" || !Array.isArray(claims)) return undefined;
      out.push({
        text: t,
        claims: claims.map((c) => ({
          observationId: String((c as { observationId?: unknown }).observationId ?? ""),
          value: Number((c as { value?: unknown }).value),
          unit: String((c as { unit?: unknown }).unit ?? ""),
        })),
      });
    }
    return out;
  } catch {
    return undefined;
  }
}

/** The message the composer gets: its prompt's {asset, plan: {decisions}, sections}. */
export function composerMessage(input: ComposerInput): string {
  const { asset } = input;
  return JSON.stringify({
    asset: { mint: asset.mint, name: sanitizeUpstreamText(asset.name).text, symbol: sanitizeUpstreamText(asset.symbol).text },
    plan: { decisions: input.decisions },
    sections: input.sections,
  });
}

/**
 * Parse `{"summary": string, "open_questions": [string]}` from model text, with
 * the same tolerance as parseFindings; anything else is rejected, never repaired.
 */
export function parseSummary(text: string): { summary: string; openQuestions: string[] } | undefined {
  const unthought = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const start = unthought.indexOf("{");
  const end = unthought.lastIndexOf("}");
  if (start < 0 || end < start) return undefined;
  try {
    const obj = JSON.parse(unthought.slice(start, end + 1)) as { summary?: unknown; open_questions?: unknown };
    if (typeof obj.summary !== "string") return undefined;
    const qs = obj.open_questions ?? [];
    if (!Array.isArray(qs) || !qs.every((q) => typeof q === "string")) return undefined;
    return { summary: obj.summary.trim(), openQuestions: (qs as string[]).slice(0, 3) };
  } catch {
    return undefined;
  }
}

/** Why one answer could not be used, or undefined when it parsed. */
type Attempt<T> = { ok: T } | { problem: string };

/**
 * Ask once and, when the answer is unusable (a provider error, or output that is
 * not valid JSON for its schema), ask exactly once more within the same Budget.
 * The retry runs warmer so a free model that rambled at temperature 0 gets a
 * different sample. A second failure is reported plainly; nothing is repaired.
 */
async function twice<T>(attempt: (temperature: number) => Promise<Attempt<T>>): Promise<Attempt<T> & { attempts: number }> {
  // A thrown call (network, refusal) counts as an unusable answer, so one bad hop cannot sink the brief.
  const once = (t: number) => attempt(t).catch((e: unknown): Attempt<T> => ({ problem: `call failed (${redact(e instanceof Error ? e.message : String(e))})` }));
  const first = await once(0);
  if ("ok" in first) return { ...first, attempts: 1 };
  const second = await once(RETRY_TEMPERATURE);
  if ("ok" in second) return { ...second, attempts: 2 };
  return { problem: `${second.problem}, on the first try and on one retry`, attempts: 2 };
}

export const RETRY_TEMPERATURE = 0.3;

export function rapSpecialists(session: Pick<BudgetSession, "call">, asset: ConfirmedAsset): Specialists {
  const ask = async (pack: EvidencePack): Promise<Finding[]> => {
    const cap = MAX_TOKENS[pack.role];
    const r = await twice<Finding[]>(async (temperature) => {
      const body = JSON.stringify({ messages: [{ role: "user", content: packMessage(asset, pack) }], max_tokens: cap, temperature });
      const call: PaidCall = await session.call(pack.role, body);
      if (call.status !== 200) return { problem: `${pack.role} specialist unavailable (HTTP ${call.status}; failed calls are not charged)` };
      const findings = parseFindings(completionText(call.text));
      if (findings) return { ok: findings };
      return { problem: `${pack.role} specialist output was not valid findings JSON${call.outputTokens >= cap ? ` (it used the whole ${cap}-token output cap)` : ""}` };
    });
    return "ok" in r ? r.ok : [{ text: "", claims: [], failure: r.problem }];
  };
  const composer = async (input: ComposerInput): Promise<ComposerOutput> => {
    const r = await twice<{ summary: string; openQuestions: string[] }>(async (temperature) => {
      const body = JSON.stringify({ messages: [{ role: "user", content: composerMessage(input) }], max_tokens: MAX_TOKENS.composer, temperature });
      const call: PaidCall = await session.call("composer", body);
      if (call.status !== 200) return { problem: `composer unavailable (HTTP ${call.status}; failed calls are not charged)` };
      const parsed = parseSummary(completionText(call.text));
      return parsed ? { ok: parsed } : { problem: "composer returned output that was not valid summary JSON" };
    });
    return "ok" in r ? { summary: r.ok.summary, openQuestions: r.ok.openQuestions } : { unavailable: r.problem };
  };
  return { market: ask, liquidity: ask, safety: ask, composer };
}
