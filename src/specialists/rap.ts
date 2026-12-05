/**
 * Model-backed specialists, each a paid RAP provider called from one Budget.
 * The specialist sees only its evidence pack (as data) and must answer with
 * findings whose claims the orchestrator then checks. Output that is not valid
 * JSON becomes no findings plus a visible note, never free text in the brief.
 */
import { sanitizeUpstreamText, type Finding } from "../claims.ts";
import type { ConfirmedAsset, EvidencePack } from "../evidence/types.ts";
import type { Specialists } from "../run.ts";
import type { BudgetSession, PaidCall } from "../rap/budget.ts";

// Ask generously: the free devnet models reason before they answer, and the
// reasoning counts against max_tokens. A provider clamps this to its own
// maxOutputTokens and charges only what was used.
const MAX_TOKENS = { market: 8000, liquidity: 8000, safety: 8000, composer: 8000 } as const;

export function packMessage(asset: ConfirmedAsset, pack: EvidencePack): string {
  return JSON.stringify({
    role: pack.role,
    asset: { mint: asset.mint, name: sanitizeUpstreamText(asset.name).text, symbol: sanitizeUpstreamText(asset.symbol).text },
    observations: pack.observations.map((o) => ({ id: o.id, metric: o.metric, unit: o.unit, value: o.value, coverage: o.coverage, ...(o.note ? { note: o.note } : {}) })),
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

export function rapSpecialists(session: BudgetSession, asset: ConfirmedAsset): Specialists {
  const ask = async (pack: EvidencePack): Promise<Finding[]> => {
    const body = JSON.stringify({
      messages: [{ role: "user", content: packMessage(asset, pack) }],
      max_tokens: MAX_TOKENS[pack.role],
      temperature: 0,
    });
    const call: PaidCall = await session.call(pack.role, body);
    if (call.status !== 200) return [{ text: `${pack.role} specialist unavailable; its call was not charged.`, claims: [] }];
    const findings = parseFindings(completionText(call.text));
    if (!findings) return [{ text: `${pack.role} specialist returned output that was not valid findings JSON; withheld.`, claims: [] }];
    return findings;
  };
  return { market: ask, liquidity: ask, safety: ask };
}
