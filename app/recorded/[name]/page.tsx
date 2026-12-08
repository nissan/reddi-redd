import { notFound } from "next/navigation";
import { BriefView } from "../../../components/BriefView.tsx";
import { buildView } from "../../../src/view.ts";
import { signedReceipt } from "../../../src/receipts.ts";
import type { Recording } from "../../../src/verify/recording.ts";
import jupDevnet from "../../../fixtures/runs/2026-12-06-jup-devnet.json";

/**
 * Committed recordings of paid runs (#40), shown as finished briefs (#58, #42).
 * A judge can audit every sentence and verify each charge's receipt in the browser
 * without starting a run or spending anything.
 */
const RECORDINGS: Record<string, { rec: Recording; label: string }> = {
  "jup-devnet": { rec: jupDevnet as unknown as Recording, label: "Jupiter (JUP), paid on Solana devnet, 6 Dec 2026" },
};

export function generateStaticParams() {
  return Object.keys(RECORDINGS).map((name) => ({ name }));
}

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const found = RECORDINGS[name];
  if (!found) notFound();
  const { rec, label } = found;
  const payees = new Map(rec.providers.map((p) => [p.role, p.payee]));
  const receipts = Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payees.get(c.role) ?? "")]));
  const view = buildView(rec.brief, receipts);
  return (
    <main className="run">
      <header className="run-head">
        <a href="/" className="back">← New brief</a>
        <h1>{view.asset.name}</h1>
        <div className="mode-badge badge-done">Recorded run · {label}</div>
      </header>
      <p className="network">Settlement: Solana devnet (test USDC) · Data: CoinGecko live, Solana mainnet tokens · Inference: free models. Recorded {new Date(rec.recordedAt).toUTCString()}; re-check offline with <code>npm run verify</code>.</p>
      <BriefView view={view} />
    </main>
  );
}
