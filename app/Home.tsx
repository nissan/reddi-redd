"use client";
import { WalletConnect } from "../components/WalletConnect.tsx";
import { TopBar } from "../components/Brandmark.tsx";
import { ProofHero } from "../components/ProofHero.tsx";
import { DemoVideo } from "../components/DemoVideo.tsx";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "live" | "fixture";
interface Candidate { mint: string; name: string; symbol: string; pools: number; top: string | null; listed: boolean }
interface Quote { asset: { mint: string; name: string; symbol: string; pools: string[] }; steps: Array<{ role: string; reason: string }>; quoteUsdc: string; decisions: string[]; lockUsdc: string }
interface Checked { mint: string; name: string; symbol: string; amount: number; valueUsd: number | null; risk: number; flags: string[] }
interface WalletReport { checked: Checked[]; notChecked: Array<{ mint: string }>; unsupported: number; suggestion: string | null; message: string; synthetic: boolean; coingeckoBalances?: { status: string; note: string } }
interface RunRow { id: string; createdAt: string; mode: Mode; status: string; query: string; chargedUsdc: string; mint: string | null; reportVersion?: number | null }
interface Example { id: string; title: string; teaser: string; mode: Mode; chargedUsdc: string; createdAt: string; reportVersion?: number | null }
interface Running { id: string; query: string; createdAt: string }
interface Listing { reportVersion?: number; live: { ready: boolean; dailyCap: number; autoMaxUsdc: number }; running: Running | null; examples: Example[]; runs: RunRow[] }
interface Stock { rwaId: string; name: string; symbol: string }

/** How a stored run is labelled in the recent list. */
function runKind(r: RunRow): string {
  if (r.mint?.startsWith("rwa:")) return r.mode === "live" ? "stock comparison, live, no payment" : "stock comparison, synthetic";
  return r.mode === "live" ? "paid devnet" : "synthetic";
}

/** A brief's report version (#117): "v4 · latest" or "v2 · older version". */
function VersionTag({ version, latest }: { version: number | null | undefined; latest: number | null }) {
  if (version === null || version === undefined || latest === null) return null;
  const current = version >= latest;
  return <span className={`version-badge ${current ? "is-latest" : "is-older"}`} title={current ? "Latest report version" : `Report v${version}; the latest is v${latest}. Open it to refresh.`}>v{version} · {current ? "latest" : "older version"}</span>;
}

export function Home() {
  const router = useRouter();
  const [live, setLive] = useState<{ ready: boolean; dailyCap: number; autoMaxUsdc: number } | null>(null);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [latestVersion, setLatestVersion] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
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
    setLatestVersion(b.reportVersion ?? null);
    setExamples(b.examples ?? []);
    setRunning(b.running ?? null);
    return b;
  }

  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<WalletReport | null>(null);
  const loaded = useRef(false);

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
    if (loaded.current) return; // React dev mode runs effects twice; a link must start one run only.
    loaded.current = true;
    void refresh().then(async (b) => {
      if (!b) return setExamples([]);
      const m: Mode = b.live.ready ? "live" : "fixture";
      changeMode(m);
      await fromLink(m, b.live);
    });
    // Runs once on load; fromLink reads the address bar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeMode(m: Mode) {
    setMode(m);
    setQ(m === "fixture" ? "ACME" : "JUP");
    setCands(null);
    setStock(null);
    setSearched(null);
    setQuote(null);
    setHoldings(null);
  }

  /** Check my wallet (issue #61): read-only holdings ranked by a CoinGecko safety baseline. Signs nothing. */
  async function checkWallet() {
    setBusy(mode === "live" ? "Reading your wallet's tokens on Solana mainnet (read-only)…" : "Reading the sample wallet…");
    setMsg(null);
    setCands(null);
    setStock(null);
    setSearched(null);
    setQuote(null);
    const owner = mode === "live" && walletAddr ? `&owner=${walletAddr}` : "";
    const r = await fetch(`/api/holdings?mode=${mode}${owner}`, { cache: "no-store" });
    const b = (await r.json()) as WalletReport & { error?: string };
    setBusy(null);
    if (!r.ok) return setMsg({ text: b.error ?? "wallet check failed" });
    setHoldings(b);
  }

  async function briefHolding(h: Checked) {
    setQ(h.mint);
    await pickMint(h.mint, mode, h.symbol);
  }

  /**
   * One-link run (issue #60): /?mint=<exact mint>&auto=1 quotes and starts with no clicks when the
   * quote is at or under the deployment's unattended cap. A name (?q=) only searches: names collide.
   */
  async function fromLink(ready: Mode, cfg: { autoMaxUsdc: number }) {
    const p = new URLSearchParams(window.location.search);
    const mint = (p.get("mint") ?? "").trim();
    const name = (p.get("q") ?? "").trim().slice(0, 80);
    if (!mint && !name) return;
    const auto = p.get("auto") === "1" || p.get("auto") === "true";
    const asked = p.get("mode");
    const m: Mode = asked === "synthetic" || asked === "fixture" ? "fixture" : ready;
    if (m !== ready) changeMode(m);
    if (!mint) {
      setQ(name);
      await doSearch(name, m);
      if (auto) setMsg({ text: "A name can match several tokens, so pick the exact mint below. Nothing starts on its own without a mint." });
      return;
    }
    setQ(mint);
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return setMsg({ text: "The link's mint is not a Solana address." });
    const qt = await pickMint(mint, m);
    if (!qt || !auto) return;
    if (m === "live" && !(Number(qt.quoteUsdc) <= cfg.autoMaxUsdc)) {
      return setMsg({ text: `This plan quotes ${qt.quoteUsdc} USDC, above the ${cfg.autoMaxUsdc.toFixed(6)} USDC unattended cap, so it did not start on its own. Check the plan and run it yourself.` });
    }
    await start(qt, m, qt.asset.symbol);
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    await doSearch(q, mode);
  }

  async function doSearch(query: string, m: Mode) {
    setBusy("Searching Solana pools on CoinGecko…");
    setMsg(null);
    setQuote(null);
    setCands(null);
    setStock(null);
    const r = await fetch(`/api/resolve?mode=${m}&q=${encodeURIComponent(query)}`);
    const b = (await r.json()) as { candidates?: Candidate[]; needsMint?: boolean; reason?: string; error?: string; stock?: Stock | null };
    setBusy(null);
    if (!r.ok || b.error) return setMsg({ text: b.error ?? "lookup failed" });
    setSearched(query.trim());
    setStock(b.stock ?? null);
    if (b.needsMint) return setMsg({ text: `${b.reason}. ${b.stock ? "Compare the stock above, or paste" : "Paste"} the token's mint address instead.` });
    setCands(b.candidates ?? []);
  }

  async function pick(c: Candidate) {
    await pickMint(c.mint, mode, c.symbol);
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

  async function pickMint(mint: string, m: Mode, label = "the token"): Promise<Quote | null> {
    setBusy(`Checking ${label} and pricing the plan…`);
    setMsg(null);
    const r = await fetch(`/api/quote?mode=${m}&mint=${mint}`);
    const b = (await r.json()) as Quote & { error?: string };
    setBusy(null);
    if (!r.ok) {
      setMsg({ text: b.error ?? "quote failed" });
      return null;
    }
    setQuote(b);
    return b;
  }

  async function start(qt: Quote | null = quote, m: Mode = mode, query: string = q) {
    if (!qt) return;
    setBusy(m === "live" ? "Opening a devnet Budget…" : "Starting a synthetic run…");
    const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: m, mint: qt.asset.mint, query }) });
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
      <TopBar>
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" className="topbar-link">Data by CoinGecko</a>
      </TopBar>
      <section className="guide pitch" aria-label="Why Reddi-REDD exists, in one minute">
        <div className="guide-body">
          <DemoVideo id="Qc3SbllBL8s" title="Why Reddi-REDD exists" length="0:59" poster="/video/pitch-poster.jpg" />
          <div className="pitch-copy">
            <p className="pitch-kicker">Start here · one minute</p>
            <p className="pitch-lead">Ask an AI about a small Solana token and it will answer with confidence. Which numbers are real?</p>
            <p className="hint">The short version of why this exists and what it does. The <a href="#guide-title">full three-minute demo</a> and three things to open are just below.</p>
          </div>
        </div>
      </section>

      <section className="hero">
        <div className="hero-copy">
          <h1>Research that only states numbers it can prove.</h1>
          <p className="tag">AI specialists read CoinGecko evidence for a Solana token or tokenized stock. Every figure in the brief cites its CoinGecko source, and the checker withholds any it cannot match.</p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#start">Start a brief</a>
            <a className="btn" href="/recorded/jup-devnet">Read a finished brief</a>
          </div>
        </div>
        <ProofHero />
      </section>

      <section className="guide" aria-labelledby="guide-title">
        <h2 id="guide-title">Watch the full demo, then open three things</h2>
        <p className="hint">Everything here is free to open: no wallet, key or payment.</p>
        <div className="guide-body">
          <DemoVideo id="ttNs38QKrlE" title="The full Reddi-REDD demo" length="2:58" poster="/video/demo-poster.jpg" />
          <ol className="guide-list">
            <li>
              <a href="/runs/63dfc3d9-8128-4c23-b9bc-3911e0986093"><b>Ride the beam, sound on</b></a>
              <span>Open the Jupiter run, turn the sound on and choose <b>Ride the beam</b> above the flow. You follow each handoff between the agents, CoinGecko and Solana devnet until the team assembles and hands you the finished report. It replays a real run and spends nothing.</span>
            </li>
            <li>
              <a href="/runs/9a89144d-d47c-467e-adf2-f5317e6473dd"><b>Go deeper on post-quantum exposure</b></a>
              <span>In the BONK run, choose <b>Go deeper</b> on <b>Post-quantum exposure</b>. It maps every key that can still change the token: here one wallet key, so a single Ed25519 signature can use one of its controls. An exposure indicator, not a prediction.</span>
            </li>
            <li>
              <a href="/runs/63dfc3d9-8128-4c23-b9bc-3911e0986093"><b>Verify the receipts</b></a>
              <span>In the same Jupiter run, scroll to <b>Payment trace</b> and choose <b>Verify in this browser</b> on each of the four specialist receipts.</span>
            </li>
          </ol>
        </div>
        <p className="hint">
          Building an agent? Start a brief with one link, one HTTP call or the MCP server at <code>/api/mcp</code>:{" "}
          <a href="https://github.com/nissan/reddi-redd/blob/main/docs/API.md" target="_blank" rel="noreferrer">read the API guide</a>. Or{" "}
          <a href="#start">start your own brief below</a>.
        </p>
      </section>

      <ol className="howto" aria-label="How a brief is made">
        <li><b>Pick a token</b><span>Search a Solana token or a tokenized stock, or let the agent check a wallet. You confirm the exact mint before anyone is hired.</span></li>
        <li><b>Specialists read CoinGecko</b><span>Market, liquidity and safety specialists each answer from the CoinGecko responses the run fetched.</span></li>
        <li><b>The checker cites or withholds</b><span>Every figure must match a cited observation. Anything that doesn&apos;t is struck out with the reason.</span></li>
      </ol>

      <section className="hero-pay">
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
                <span className="meta">{x.mode === "live" ? `paid devnet run · ${Number(x.chargedUsdc).toFixed(6)} USDC` : "synthetic run · no charge"} <VersionTag version={x.reportVersion} latest={latestVersion} /></span>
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

      <WalletConnect onAddress={(a) => { setWalletAddr(a); if (!a) setHoldings(null); }} />

      <section className="card start" id="start">
        <h2>Start a brief</h2>
        <div className="mode">
          <button className={mode === "live" ? "on" : ""} disabled={!live?.ready} onClick={() => changeMode("live")} title={live && !live.ready ? "Live runs are not configured on this deployment" : ""}>
            Paid run on Solana devnet
          </button>
          <button className={mode === "fixture" ? "on" : ""} onClick={() => changeMode("fixture")}>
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

        {(mode === "fixture" || walletAddr) && (
          <p className="hint">
            Or <button className="linkish" onClick={checkWallet} disabled={!!busy}>{mode === "live" ? "check my wallet" : "check a sample wallet"}</button>: the agent reads what the wallet holds{mode === "live" ? " on Solana mainnet (read-only, nothing to sign, the address is not stored)" : ""} and suggests the riskiest holding to brief first.
          </p>
        )}

        {holdings && (
          <div className="cands">
            <p className="step">{holdings.message}</p>
            {holdings.coingeckoBalances && (
              <p className="hint" data-balances={holdings.coingeckoBalances.status}>Balance check: {holdings.coingeckoBalances.note}</p>
            )}
            {holdings.checked.map((h) => (
              <button key={h.mint} className={`cand ${quote?.asset.mint === h.mint ? "picked" : ""}`} onClick={() => briefHolding(h)} disabled={!!busy}>
                <strong>{h.name} ({h.symbol}){h.mint === holdings.suggestion ? " · check first" : ""}</strong>
                <span className="mono">{h.mint}</span>
                <span>
                  {h.amount.toLocaleString()} held{h.valueUsd !== null ? `, about $${h.valueUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : ""} · {h.flags.length ? h.flags.join("; ") : "no baseline flags"}
                </span>
              </button>
            ))}
            {(holdings.unsupported > 0 || holdings.notChecked.length > 0) && (
              <p className="hint">
                {holdings.unsupported > 0 ? `${holdings.unsupported} token(s) have no Solana pool on CoinGecko and were skipped. ` : ""}
                {holdings.notChecked.length > 0 ? `${holdings.notChecked.length} smaller holding(s) were not checked.` : ""}
              </p>
            )}
            {holdings.synthetic && <p className="hint">Sample wallet with synthetic tokens; not live data.</p>}
          </div>
        )}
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
              <button className="go" onClick={() => start()} disabled={!!busy}>Run the agents</button>
            )}
            <p className="hint">
              Unattended: <a href={`/?mint=${quote.asset.mint}${mode === "fixture" ? "&mode=synthetic" : ""}&auto=1`}>one-link run</a> for this mint, or let an agent call it (<a href="https://github.com/nissan/reddi-redd/blob/main/docs/API.md">API and MCP</a>).
            </p>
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
          {(showAll ? runs : runs.slice(0, 8)).map((r) => (
            <li key={r.id}>
              <a href={`/runs/${r.id}`}>{r.query}</a> <VersionTag version={r.reportVersion} latest={latestVersion} /> · {runKind(r)} · {r.status} · {Number(r.chargedUsdc).toFixed(6)} USDC · {new Date(r.createdAt).toLocaleString()}
            </li>
          ))}
        </ul>
        {runs.length > 8 && <button className="linkish more" onClick={() => setShowAll((v) => !v)}>{showAll ? "Show fewer" : `Show all ${runs.length} runs`}</button>}
      </section>

      <footer className="foot">
        Market data from <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a>. Optional specialist payments through the Reddi Agent Protocol on Solana. Not investment advice.
      </footer>
    </main>
  );
}
