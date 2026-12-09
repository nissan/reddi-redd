import "server-only";
import { buildView, type BriefView } from "../../src/view.ts";
import { signedReceipt } from "../../src/receipts.ts";
import type { Recording } from "../../src/verify/recording.ts";
import jupDevnet from "../../fixtures/runs/2026-12-06-jup-devnet.json";

/**
 * Committed recordings of paid runs (#40), shown as finished briefs (#58, #42) and
 * answerable by the concierge (#82) without a database.
 */
export const RECORDINGS: Record<string, { rec: Recording; label: string }> = {
  "jup-devnet": { rec: jupDevnet as unknown as Recording, label: "Jupiter (JUP), paid on Solana devnet, 6 Dec 2026" },
};

export function recordedView(name: string): BriefView | null {
  const found = RECORDINGS[name];
  if (!found) return null;
  const { rec } = found;
  const payees = new Map(rec.providers.map((p) => [p.role, p.payee]));
  const receipts = Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payees.get(c.role) ?? "")]));
  return buildView(rec.brief, receipts);
}
