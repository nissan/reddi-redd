"use client";
import { WalletConnect } from "../components/WalletConnect.tsx";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "live" | "fixture";
interface Candidate { mint: string; name: string; symbol: string; pools: number; top: string | null; listed: boolean }
interface Quote { asset: { mint: string; name: string; symbol: string; pools: string[] }; steps: Array<{ role: string; reason: string }>; quoteUsdc: string; decisions: string[]; lockUsdc: string }
interface RunRow { id: string; createdAt: string; mode: Mode; status: string; query: string; chargedUsdc: string; mint: string | null }
interface Example { id: string; title: string; teaser: string; mode: Mode; chargedUsdc: string; createdAt: string }
interface Running { id: string; query: string; createdAt: string }
interface Listing { live: { ready: boolean; dailyCap: number }; running: Running | null; examples: Example[]; runs: RunRow[] }
interface Stock { rwaId: string; name: string; symbol: string }

/** How a stored run is labelled in the recent list. */
function runKind(r: RunRow): string {
  if (r.mint?.startsWith("rwa:")) return r.mode === "live" ? "stock comparison, live, no payment" : "stock comparison, synthetic";
  return r.mode === "live" ? "paid devnet" : "synthetic";
}

export function Home() {
  const router = useRouter();
  const [live, setLive] = useState<{ ready: boolean; dailyCap: number } | null>(null);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [mode, setMode] = useState<Mode>("fixture");
  const [q, setQ] = useState("");
  const [cands, setCands] = useState<Candidate[] | null>(null);
  const [stock, setStock] = useState<Stock | null>(null);
  const [searched, setSearched] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; runningId?: string } | null>(null);
  const [examples, setExamples] = useState<Example[] | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  // Set when the visitor asked to start their run as soon as the one in progress ends.
  const [queued, setQueued] = useState(false);

  async function refresh(): Promise<Listing | null> {
    const r = await fetch("/api/runs", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return null;
    const b = (await r.json()) as Listing;
    setLive(b.live);
    setRuns(b.runs);
    setExamples(b.examples ?? []);
    setRunning(b.running ?? null);
    return b;
  }

  useEffect(() => {
    void refresh().then((b) => {
      if (b?.live.ready) setMode("live");
      else if (!b) setExamples([]);
    });
  }, []);

  // While someone else's paid run is going, check every 10 s so the banner clears and a queued run starts.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void refresh(), 10_000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (queued && !running && quote) {
      setQueued(false);
      void start();
    }
    // start() reads the current quote and mode; re-running only on these is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued, running]);

  useEffect(() => {
    setQ(mode === "fixture" ? "ACME" : "JUP");
    setCands(null);
    setStock(null);
    setSearched(null);
    setQuote(null);
  }, [mode]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy("Searching Solana pools on CoinGecko…");
    setMsg(null);
    setQuote(null);
    setCands(null);
    setStock(null);
    const r = await fetch(`/api/resolve?mode=${mode}&q=${encodeURIComponent(q)}`);
    const b = (await r.json()) as { candidates?: Candidate[]; needsMint?: boolean; reason?: string; error?: string; stock?: Stock | null };
    setBusy(null);
    if (!r.ok || b.error) return setMsg({ text: b.error ?? "lookup failed" });
    setSearched(q.trim());
    setStock(b.stock ?? null);
    if (b.needsMint) return setMsg({ text: `${b.reason}. ${b.stock ? "Compare the stock above, or paste" : "Paste"} the token's mint address instead.` });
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

  async function startStock() {
    if (!stock) return;
    setBusy(`Comparing ${stock.name}'s Solana wrappers…`);
    const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, kind: "stock", rwaId: stock.rwaId, query: q }) });
    const b = (await r.json()) as { id?: string; error?: string };
    setBusy(null);
    if (!r.ok || !b.id) return setMsg({ text: b.error ?? "could not start" });
    router.push(`/runs/${b.id}`);
  }

  async function start() {
    if (!quote) return;
    setBusy(mode === "live" ? "Opening a devnet Budget…" : "Starting a synthetic run…");
    const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, mint: quote.asset.mint, query: q }) });
    const b = (await r.json()) as { id?: string; error?: string; runningId?: string };
    setBusy(null);
    if (r.status === 409 && b.runningId) {
      void refresh();
      return setMsg({ text: b.error ?? "A paid devnet run is in progress.", runningId: b.runningId });
    }
    if (!r.ok || !b.id) return setMsg({ text: b.error ?? "could not start", runningId: b.runningId });
    router.push(`/runs/${b.id}`);
  }

  return (
    <main className="home">
      <section className="hero">
        <h1>Reddi-REDD</h1>
        <p className="tag">The research agent that refuses to state a number it can&apos;t prove. AI specialists read CoinGecko evidence for a Solana token; every figure in the brief cites its CoinGecko source, and the checker withholds any it cannot match.</p>
        <details className="rap-note">
          <summary>How the specialists are paid</summary>
          <p>
            Payment is an optional layer, not the core of the brief. On a paid run the specialists are hired through the Reddi Agent Protocol
            (RAP): your wallet opens a capped USDC Budget on Solana that only the four specialist wallets can draw from, a single-use key signs
            each call, every answer comes with a receipt signed by the specialist&apos;s wallet stating its tokens and cost, and closing the Budget
            returns what was not used. A synthetic run makes no payment at all.
          </p>
        </details>
      </section>

      <section className="card examples">
        <h2>Finished briefs</h2>
        <p className="hint">Open one to see the whole run replayed: CoinGecko calls, each specialist, the checker and, on paid runs, every receipt.</p>
        {examples === null && (
          <div className="gallery" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="example skeleton" />)}
          </div>
        )}
        {examples && examples.length === 0 && <p className="hint">No finished briefs are stored on this deployment yet. A synthetic run below takes a few seconds.</p>}
        {examples && examples.length > 0 && (
          <div className="gallery">
            {examples.map((x) => (
              <a key={x.id} className="example" href={`/runs/${x.id}`}>
                <strong>{x.title}</strong>
                <span className="teaser">{x.teaser}</span>
                <span className="meta">{x.mode === "live" ? `paid devnet run · ${Number(x.chargedUsdc).toFixed(6)} USDC` : "synthetic run · no charge"}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      {running && (
        <section className="card inprogress" role="status">
          <p>
            A paid devnet run for <strong>{running.query}</strong> is in progress (one runs at a time).{" "}
            <a href={`/runs/${running.id}`}>Watch it live</a>. You can pick your token now; {queued ? "yours will start as soon as it ends." : "start yours when it ends, or queue it below."}
          </p>
        </section>
      )}

      <WalletConnect />

      <section className="card">
        <div className="mode">
          <button className={mode === "live" ? "on" : ""} disabled={!live?.ready} onClick={() => setMode("live")} title={live && !live.ready ? "Live runs are not configured on this deployment" : ""}>
            Paid run on Solana devnet
          </button>
          <button className={mode === "fixture" ? "on" : ""} onClick={() => setMode("fixture")}>
            Synthetic run (no network)
          </button>
        </div>
        <p className="hint">
          {live === null && mode !== "live"
            ? "Checking what this deployment can run…"
            : mode === "live"
            ? `Live CoinGecko data for Solana mainnet tokens. Four agents are hired and paid in devnet test USDC from our demo wallet (up to ${live?.dailyCap ?? 20} runs a day). Nothing you do here costs you anything.`
            : "Recorded synthetic CoinGecko responses for made-up tokens (try ACME, or the made-up stock Acme Corp). Agents answer locally; nothing is paid."}
          {mode === "live" && " Type a stock such as Tesla to compare its tokenized versions on Solana instead (free, no agents hired)."}
        </p>

        <form onSubmit={search} className="search">
          <label htmlFor="q">1. Which token?</label>
          <div className="row">
            <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Token name, symbol, mint, or a stock" />
            <button type="submit" disabled={!!busy || !q.trim()}>Find</button>
          </div>
        </form>

        {stock && (
          <div className="stock">
            <p className="step">{stock.name}{stock.symbol ? ` (${stock.symbol})` : ""} is a tokenized stock on CoinGecko</p>
            <p>Compare its Solana wrappers side by side: price, gap to the share, pool reserve and the issuer controls read from each mint. No agent is hired and nothing is paid.</p>
            <button className="go" onClick={startStock} disabled={!!busy}>Compare Solana wrappers</button>
          </div>
        )}
        {!stock && searched && (cands || msg) && <p className="hint">No tokenized stock matched &ldquo;{searched}&rdquo;, so this is a Solana token search.</p>}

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
            {running && mode === "live" ? (
              <button className="go" onClick={() => setQueued(true)} disabled={!!busy || queued}>{queued ? "Queued: starts when the current run ends" : "Start mine when the current run ends"}</button>
            ) : (
              <button className="go" onClick={start} disabled={!!busy}>Run the agents</button>
            )}
          </div>
        )}

        {busy && <p className="busy">{busy}</p>}
        {msg && (
          <p className="error">
            {msg.text} {msg.runningId && <a href={`/runs/${msg.runningId}`}>Watch the run in progress</a>}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Recent runs</h2>
        {runs.length === 0 && <p className="hint">No stored runs yet.</p>}
        <ul className="runs">
          {runs.map((r) => (
            <li key={r.id}>
              <a href={`/runs/${r.id}`}>{r.query}</a> · {runKind(r)} · {r.status} · {Number(r.chargedUsdc).toFixed(6)} USDC · {new Date(r.createdAt).toLocaleString()}
            </li>
          ))}
        </ul>
      </section>

      <footer className="foot">
        Market data from <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a>. Optional specialist payments through the Reddi Agent Protocol on Solana. Not investment advice.
      </footer>
    </main>
  );
}
