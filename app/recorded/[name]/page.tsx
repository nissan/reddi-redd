import { notFound } from "next/navigation";
import { BriefView } from "../../../components/BriefView.tsx";
import { Concierge } from "../../../components/Concierge.tsx";
import { RECORDINGS, recordedGlance, recordedView } from "../../../lib/server/recordings.ts";
import { TopBar } from "../../../components/Brandmark.tsx";

export function generateStaticParams() {
  return Object.keys(RECORDINGS).map((name) => ({ name }));
}

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const found = RECORDINGS[name];
  if (!found) notFound();
  const { rec, label } = found;
  const view = recordedView(name)!;
  return (
    <main className="run">
      <TopBar>
        <a href="/#start" className="btn btn-small">New brief</a>
      </TopBar>
      <header className="run-head">
        <h1>{view.asset.name}</h1>
        <div className="mode-badge badge-done">Recorded run · {label}</div>
      </header>
      <p className="network">Settlement: Solana devnet (test USDC) · Data: CoinGecko live, Solana mainnet tokens · Inference: free models. Recorded {new Date(rec.recordedAt).toUTCString()}; re-check offline with <code>npm run verify</code>.</p>
      <BriefView view={view} glance={recordedGlance(name, view)} />
      <Concierge view={view} target={{ recorded: name }} />
    </main>
  );
}
