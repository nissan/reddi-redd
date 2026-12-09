import "server-only";
import { buildView, type BriefView } from "../../src/view.ts";
import { signedReceipt } from "../../src/receipts.ts";
import type { Recording } from "../../src/verify/recording.ts";
import jupDevnet from "../../fixtures/runs/2026-12-06-jup-devnet.json";
import { checkGlance, ruleGlance, type GlanceSpec } from "../../src/a2ui/glance.ts";
import jupDevnetGlance from "../../fixtures/glance/jup-devnet.json";

/**
 * Committed recordings of paid runs (#40), shown as finished briefs (#58, #42) and
 * answerable by the concierge (#82) without a database.
 */
export const RECORDINGS: Record<string, { rec: Recording; label: string; glance?: unknown }> = {
  "jup-devnet": { rec: jupDevnet as unknown as Recording, label: "Jupiter (JUP), paid on Solana devnet, 6 Dec 2026", glance: jupDevnetGlance },
};

export function recordedView(name: string): BriefView | null {
  const found = RECORDINGS[name];
  if (!found) return null;
  const { rec } = found;
  const payees = new Map(rec.providers.map((p) => [p.role, p.payee]));
  const receipts = Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payees.get(c.role) ?? "")]));
  return buildView(rec.brief, receipts);
}

/**
 * A recording's visuals (#89): the layout a model composed for it once (committed beside the
 * recording, re-checked here on every build), else the rule layout.
 */
export function recordedGlance(name: string, view: BriefView): GlanceSpec {
  const stored = RECORDINGS[name]?.glance as GlanceSpec | undefined;
  if (stored?.components) {
    const checked = checkGlance(stored.components, view);
    if (checked.ok) return { ...stored, components: checked.components };
    return { source: "rules", fallbackReason: `the stored layout failed the checks: ${checked.reasons.slice(0, 2).join("; ")}`, components: ruleGlance(view) };
  }
  return { source: "rules", components: ruleGlance(view) };
}
