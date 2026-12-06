"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "live" | "fixture";
interface Candidate { mint: string; name: string; symbol: string; pools: number; top: string | null; listed: boolean }
interface Quote { asset: { mint: string; name: string; symbol: string; pools: string[] }; steps: Array<{ role: string; reason: string }>; quoteUsdc: string; decisions: string[]; lockUsdc: string }
interface RunRow { id: string; createdAt: string; mode: Mode; status: string; query: string; chargedUsdc: string }

export function Home() {
  const router = useRouter();
  const [live, setLive] = useState<{ ready: boolean; dailyCap: number } | null>(null);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [mode, setMode] = useState<Mode>("fixture");
  const [q, setQ] = useState("");
  const [cands, setCands] = useState<Candidate[] | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; runningId?: string } | null>(null);

  useEffect(() => {
    void fetch("/api/runs", { cache: "no-store" }).then(async (r) => {
      const b = (await r.json()) as { live: { ready: boolean; dailyCap: number }; runs: RunRow[] };
      setLive(b.live);
      setRuns(b.runs);
      if (b.live.ready) setMode("live");
    });
  }, []);

  useEffect(() => {
    setQ(mode === "fixture" ? "ACME" : "JUP");
    setCands(null);
    setQuote(null);
  }, [mode]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy("Searching Solana pools on CoinGecko…");
    setMsg(null);
    setQuote(null);
    const r = await fetch(`/api/resolve?mode=${mode}&q=${encodeURIComponent(q)}`);
    const b = (await r.json()) as { candidates?: Candidate[]; needsMint?: boolean; reason?: string; error?: string };
    setBusy(null);
    if (!r.ok || b.error) return setMsg({ text: b.error ?? "lookup failed" });
    if (b.needsMint) return setMsg({ text: `${b.reason}. Paste the token's mint address instead.` });
    setCands(b.candidates ?? []);
  }

  async function pick(c: Candidate) {
    setBusy(`Checking ${c.symbol} and pricing the plan…`);
    setMsg(null);
    const r = await fetch(`/api/quote?mode=${mode}&mint=${c.mint}`);
    const b = (await r.json()) as Quote & { error?: string };
    setBusy(null);
    if (!r.ok) return setMsg({ text: b.error ?? "quote failed" });
    setQuote(b);
  }

  async function start() {
    if (!quote) return;
    setBusy(mode === "live" ? "Opening a devnet Budget…" : "Starting a synthetic run…");
    const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, mint: quote.asset.mint, query: q }) });
    const b = (await r.json()) as { id?: string; error?: string; runningId?: string };
    setBusy(null);
    if (!r.ok || !b.id) return setMsg({ text: b.error ?? "could not start", runningId: b.runningId });
    router.push(`/runs/${b.id}`);
  }

  return (
    <main className="home">
      <section className="hero">
        <h1>Reddi-REDD</h1>
        <p className="tag">Due diligence for Solana tokens from CoinGecko data. AI specialist agents analyse CoinGecko market, pool and holder evidence, and every number in the brief is checked against the exact CoinGecko field it came from.</p>
      </section>

      <section className="card">
        <div className="mode">
          <button className={mode === "live" ? "on" : ""} disabled={!live?.ready} onClick={() => setMode("live")} title={live?.ready ? "" : "Live runs are not configured on this deployment"}>
            Paid run on Solana devnet
          </button>
          <button className={mode === "fixture" ? "on" : ""} onClick={() => setMode("fixture")}>
            Synthetic run (no network)
          </button>
        </div>
        <p className="hint">
          {mode === "live"
            ? `Live CoinGecko data for Solana mainnet tokens. Four agents are hired and paid in devnet test USDC from our demo wallet (up to ${live?.dailyCap ?? 20} runs a day). Nothing you do here costs you anything.`
            : "Recorded synthetic CoinGecko responses for made-up tokens (try ACME). Agents answer locally; nothing is paid."}
        </p>

        <form onSubmit={search} className="search">
          <label htmlFor="q">1. Which token?</label>
          <div className="row">
            <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, symbol or mint address" />
            <button type="submit" disabled={!!busy || !q.trim()}>Find</button>
          </div>
        </form>

        {cands && (
          <div className="cands">
            <p className="step">2. Confirm the exact Solana mint (no agent is hired before you do)</p>
            {cands.length === 0 && <p>No matching tokens.</p>}
            {cands.slice(0, 6).map((c) => (
              <button key={c.mint} className={`cand ${quote?.asset.mint === c.mint ? "picked" : ""}`} onClick={() => pick(c)} disabled={!!busy}>
                <strong>{c.name} ({c.symbol})</strong>
                <span className="mono">{c.mint}</span>
                <span>{c.pools} pool(s){c.top ? `, deepest ${c.top}` : ""}{c.listed ? " · listed coin" : ""}</span>
              </button>
            ))}
          </div>
        )}

        {quote && (
          <div className="quote">
            <p className="step">3. Accept the plan</p>
            <ul>
              {quote.steps.map((s) => (
                <li key={s.role}><strong>{s.role}</strong>: {s.reason}</li>
              ))}
            </ul>
            {quote.decisions.map((d) => (
              <p key={d} className="decision">Planner: {d}</p>
            ))}
            <p>Estimated cost <strong>{quote.quoteUsdc} USDC</strong> (metered per token; you are charged what is used). Locked in the Budget: {quote.lockUsdc}.</p>
            <button className="go" onClick={start} disabled={!!busy}>Run the agents</button>
          </div>
        )}

        {busy && <p className="busy">{busy}</p>}
        {msg && (
          <p className="error">
            {msg.text} {msg.runningId && <a href={`/runs/${msg.runningId}`}>Watch the run in progress</a>}
          </p>
        )}
      </section>

      <details className="card how">
        <summary>How it works, and where the payments fit</summary>
        <h3>The core: CoinGecko evidence in, checked brief out</h3>
        <ol>
          <li>You pick a token and confirm its exact Solana mint, found with CoinGecko on-chain search.</li>
          <li>The planner reads a CoinGecko baseline and decides which specialists to hire. It adds a deeper Safety pass when holders are concentrated or an authority is live.</li>
          <li>The orchestrator calls CoinGecko itself and turns each figure into a cited observation (endpoint, field, time, digest). The specialists (market, liquidity, safety) only reason over those observations.</li>
          <li>A deterministic claim checker withholds any sentence whose numbers don&apos;t match the cited CoinGecko field. A composer writes the summary and may not add figures of its own.</li>
        </ol>
        <h3>Supporting layer: paying the specialists on Solana</h3>
        <p>
          Each specialist runs as an independent paid agent. To pay them fairly we use the Reddi Agent Protocol (RAP), our existing payment rail on Solana. It was built before this hackathon and is not what this entry is about.
        </p>
        <ul>
          <li><strong>Budget:</strong> before any agent is hired, a small USDC amount is locked in a Budget account on Solana that can only pay the agents on this run.</li>
          <li><strong>Metered calls:</strong> each specialist charges for the tokens its model actually used and returns a receipt it signed that names this Budget. The brief marks every receipt as verified or not.</li>
          <li><strong>Close:</strong> when the brief is done the Budget closes and the unspent USDC goes back. The open and close transactions are linked so anyone can check them on Solana Explorer.</li>
        </ul>
        <p className="hint">On this site everything is paid in devnet test USDC from our demo wallet. The synthetic mode runs the same CoinGecko-to-brief pipeline with no payments at all.</p>
      </details>

      <section className="card">
        <h2>Recent runs</h2>
        {runs.length === 0 && <p className="hint">No stored runs yet.</p>}
        <ul className="runs">
          {runs.map((r) => (
            <li key={r.id}>
              <a href={`/runs/${r.id}`}>{r.query}</a> · {r.mode === "live" ? "paid devnet" : "synthetic"} · {r.status} · {Number(r.chargedUsdc).toFixed(6)} USDC · {new Date(r.createdAt).toLocaleString()}
            </li>
          ))}
        </ul>
      </section>

      <footer className="foot">
        Market data from <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a>. Specialists paid on Solana through the Reddi Agent Protocol. Not investment advice.
      </footer>
    </main>
  );
}
