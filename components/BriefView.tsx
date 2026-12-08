"use client";
/**
 * The finished brief (#58 readable brief, #42 sentence audit).
 *
 * Opens with three rule-based answers, then the checked summary and each
 * specialist's sentences. Tap any sentence or citation to see the CoinGecko
 * observation behind it, the claim check and the specialist's charge, and
 * verify that charge's signed receipt in this browser.
 */
import { useState } from "react";
import type { BriefView as View, ViewCharge, ViewObservation, ViewSentence } from "../src/view.ts";
import type { AnswerStatus } from "../src/answers.ts";
import { verifyReceipt, type ReceiptCheck } from "../lib/client/receipt.ts";
import "./brief.css";

type Pick =
  | { kind: "sentence"; role: string; sentence: ViewSentence }
  | { kind: "observation"; id: string };

const STATUS_LABEL: Record<AnswerStatus, string> = { clear: "Clear", caution: "Caution", unknown: "Unknown" };

function short(s: string, head = 4, tail = 4): string {
  return s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;
}

function sourceName(o: ViewObservation): string {
  if (o.derivation) return "Derived from CoinGecko figures";
  if (o.endpoint.startsWith("/onchain")) return "CoinGecko onchain (GeckoTerminal)";
  if (o.endpoint.startsWith("solana-rpc")) return "Solana RPC (mint account)";
  return "CoinGecko API";
}

/** A citation chip. With `value`, it reads as the figure itself ("$696.1M"), for prose that only cites. */
function Chip({ o, id, value, onPick }: { o?: ViewObservation; id: string; value?: boolean; onPick: (p: Pick) => void }) {
  const title = o ? `${id}: ${o.exact} · ${sourceName(o)} ${o.endpoint}` : `${id}: no such observation`;
  return (
    <button type="button" className={`cite${value ? " cite-value" : ""}`} title={title} onClick={(e) => { e.stopPropagation(); onPick({ kind: "observation", id }); }}>
      {value && o ? <><b>{o.readable}</b> <span>{id}</span></> : id}
    </button>
  );
}

/** Prose with [M3]-style citations turned into chips. */
function Prose({ text, view, valueChips, onPick }: { text: string; view: View; valueChips?: boolean; onPick: (p: Pick) => void }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  let k = 0;
  for (const m of text.matchAll(/\[([A-Z]\d+(?:\s*,\s*[A-Z]?\d+)*)\]/g)) {
    parts.push(text.slice(at, m.index));
    let letter = "";
    for (const raw of m[1]!.split(",")) {
      const t = raw.trim();
      const id = /^[A-Z]/.test(t) ? t : `${letter}${t}`;
      letter = id[0]!;
      parts.push(<Chip key={k++} id={id} o={view.observations[id]} value={valueChips} onPick={onPick} />);
    }
    at = m.index! + m[0].length;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

function Sentence({ s, role, view, valueChips, onPick, picked }: { s: ViewSentence; role: string; view: View; valueChips?: boolean; onPick: (p: Pick) => void; picked: boolean }) {
  const withheld = s.status !== "ok";
  return (
    <li className={`sentence${withheld ? " withheld" : ""}${picked ? " picked" : ""}`} onClick={() => onPick({ kind: "sentence", role, sentence: s })}>
      {s.text ? <span className="sentence-text"><Prose text={s.text} view={view} valueChips={valueChips} onPick={onPick} /></span> : <span className="sentence-text">(no usable output)</span>}
      {withheld && <span className="why">Checker withheld this: {s.reasons.join("; ")}</span>}
    </li>
  );
}

function ChargeRow({ c, budget, cluster }: { c: ViewCharge; budget?: string; cluster: string }) {
  const [check, setCheck] = useState<ReceiptCheck | "running" | null>(null);
  const run = async () => {
    if (!c.receipt) return;
    setCheck("running");
    setCheck(await verifyReceipt(c.receipt, { provider: c.provider, ...(budget ? { budget } : {}) }));
  };
  return (
    <div className="charge">
      <div className="charge-head">
        <b>{c.role}</b>
        <span>{c.status === 200 ? `${c.inputTokens.toLocaleString()} in / ${c.outputTokens.toLocaleString()} out tokens` : `failed (HTTP ${c.status}), not charged`}</span>
        <span className="mono">{c.costUsdc} USDC</span>
        <a className="mono" href={`https://explorer.solana.com/address/${c.provider}${cluster}`} target="_blank" rel="noreferrer">provider {short(c.provider)}</a>
      </div>
      {c.status === 200 && (
        c.receipt ? (
          <div className="verify">
            <button type="button" onClick={run} disabled={check === "running"}>{check === "running" ? "Verifying…" : "Verify receipt in this browser"}</button>
            {check && check !== "running" && (check.ok ? (
              <span className="verified">
                ✓ Signature valid for provider {short(c.provider)} · names Budget {short(check.facts.budget ?? "")} · {check.facts.inputTokens} in / {check.facts.outputTokens} out tokens{check.facts.cumulativeCost ? ` · provider's running charge ${(Number(check.facts.cumulativeCost) / 1e6).toFixed(6)} USDC (call ${check.facts.sequence})` : ""} · model {check.facts.model}
              </span>
            ) : (
              <span className="unverified">✗ Not verified: {check.reason}</span>
            ))}
          </div>
        ) : (
          <div className="verify"><span className="muted">No signed receipt stored for this call{c.serverVerified ? " (the server verified it during the run)" : ""}.</span></div>
        )
      )}
    </div>
  );
}

function ObservationCard({ o }: { o: ViewObservation }) {
  return (
    <div className="obs">
      <div className="obs-head"><b>{o.id}</b> {o.metric.replace(/_/g, " ")} <span className="obs-value">{o.readable}</span></div>
      <dl>
        <dt>Exact value</dt><dd className="mono">{o.exact}</dd>
        <dt>Source</dt><dd>{sourceName(o)}{o.synthetic ? " · synthetic fixture, not live data" : ""}</dd>
        {o.derivation ? <><dt>Derived</dt><dd className="mono">{o.derivation}</dd></> : <><dt>Endpoint</dt><dd className="mono">{o.endpoint}{o.query ? `?${o.query}` : ""}</dd><dt>JSON pointer</dt><dd className="mono">{o.pointer}</dd></>}
        <dt>Retrieved</dt><dd>{new Date(o.retrievedAt).toLocaleString()}{o.observedAt ? ` · observed ${new Date(o.observedAt).toLocaleString()}` : ""}</dd>
        <dt>Response digest</dt><dd className="mono">sha256 {o.digest.slice(0, 16)}…</dd>
        {o.payment && <><dt>Bought over x402</dt><dd>{o.payment.amountUsdc} USDC on {o.payment.network}{o.payment.explorer ? <> · <a href={o.payment.explorer} target="_blank" rel="noreferrer">settlement</a></> : ""}</dd></>}
        {o.note && <><dt>Note</dt><dd>{o.note}</dd></>}
      </dl>
    </div>
  );
}

function Panel({ pick, view, onClose }: { pick: Pick; view: View; onClose: () => void }) {
  const ids = pick.kind === "sentence" ? pick.sentence.ids : [pick.id];
  const charge = pick.kind === "sentence" ? view.payments?.charges.find((c) => c.role === pick.role) : undefined;
  return (
    <aside className="audit" aria-label="Evidence for the selected sentence">
      <div className="audit-head">
        <b>{pick.kind === "sentence" ? "Sentence audit" : `Evidence ${pick.id}`}</b>
        <button type="button" onClick={onClose} aria-label="Close">×</button>
      </div>
      {pick.kind === "sentence" && (
        <>
          <p className={`audit-sentence${pick.sentence.status !== "ok" ? " withheld" : ""}`}>{pick.sentence.original ?? pick.sentence.text}</p>
          <p className={pick.sentence.status === "ok" ? "verified" : "unverified"}>
            {pick.sentence.status === "ok" ? "✓ Passed the claim checker" : `✗ Withheld by the claim checker: ${pick.sentence.reasons.join("; ")}`}
          </p>
          {pick.sentence.claims.length > 0 && (
            <table className="claims">
              <thead><tr><th>Cites</th><th>Sentence says</th><th>CoinGecko says</th><th></th></tr></thead>
              <tbody>
                {pick.sentence.claims.map((c, i) => (
                  <tr key={i}><td>{c.id}</td><td className="mono">{c.written}</td><td className="mono">{c.observed}</td><td>{c.ok ? "✓" : "✗"}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {pick.sentence.ids.length === 0 && <p className="muted">This sentence cites no evidence and states no figure.</p>}
        </>
      )}
      {ids.map((id) => (view.observations[id] ? <ObservationCard key={id} o={view.observations[id]!} /> : <p key={id} className="unverified">{id}: no such observation in this brief.</p>))}
      {charge && (
        <>
          <h4>What this specialist charged</h4>
          <ChargeRow c={charge} budget={view.payments?.budget} cluster={view.payments?.cluster ?? ""} />
        </>
      )}
      {pick.kind === "sentence" && !view.payments && <p className="muted">Synthetic run: no specialist was paid.</p>}
      <p className="attrib">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a>.</p>
    </aside>
  );
}

export function BriefView({ view }: { view: View }) {
  const [pick, setPick] = useState<Pick | null>(null);
  const obsCount = Object.keys(view.observations).length;
  const p = view.payments;
  const isPicked = (s: ViewSentence) => pick?.kind === "sentence" && pick.sentence === s;
  return (
    <section className="brief2">
      <header className="brief2-head">
        <h2>{view.asset.name} <span className="muted">({view.asset.symbol})</span></h2>
        <p className="muted mono">mint {short(view.asset.mint, 6, 6)}</p>
        {view.synthetic && <p className="synthetic">Synthetic fixture run. These figures are recorded test data, not live market data.</p>}
        <p className="cost">
          This brief cost <b>{view.cost.totalUsdc} USDC</b>: specialists {view.cost.specialistsUsdc} + CoinGecko data {view.cost.dataUsdc}
          {" · "}claim checker: {view.checker.passed} passed{view.checker.withheld ? <span className="amber">, {view.checker.withheld} withheld</span> : ", none withheld"}
        </p>
      </header>

      <div className="answers">
        {view.answers.map((a) => (
          <article key={a.key} className={`answer answer-${a.status}`}>
            <div className="answer-top"><span className={`status status-${a.status}`}>{STATUS_LABEL[a.status]}</span><h3>{a.question}</h3></div>
            <p className="headline">{a.headline}</p>
            <ul>
              {a.points.map((pt, i) => (
                <li key={i} className={pt.flag ? "flag" : ""}>
                  {pt.text} {pt.ids.map((id) => <Chip key={id} id={id} o={view.observations[id]} onPick={setPick} />)}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className="muted small">Status comes from fixed rules over the cited CoinGecko figures, not from the models. Tap any figure or sentence to audit it.</p>

      {view.summary && (
        <section className="summary">
          <h3>In short</h3>
          {view.summary.status === "ok" ? (
            <>
              <ul className="sentences">{view.summary.sentences.map((s, i) => <Sentence key={i} s={s} role="composer" view={view} valueChips onPick={setPick} picked={isPicked(s)} />)}</ul>
              {view.summary.openQuestions.length > 0 && (
                <>
                  <h4>Check next</h4>
                  <ul className="sentences">{view.summary.openQuestions.map((s, i) => <Sentence key={i} s={s} role="composer" view={view} valueChips onPick={setPick} picked={isPicked(s)} />)}</ul>
                </>
              )}
            </>
          ) : (
            <p className="withheld-box">Summary withheld by the checker: {view.summary.reasons.join("; ")}. The specialists' checked sentences below still stand.</p>
          )}
        </section>
      )}

      {view.sections.map((s) => (
        <section key={s.role} className="specialist">
          <h3>{s.title} <span className="muted small">{s.passed} passed{s.withheld ? <span className="amber"> · checker caught {s.withheld}</span> : ""}</span></h3>
          <ul className="sentences">{s.sentences.map((x, i) => <Sentence key={i} s={x} role={s.role} view={view} onPick={setPick} picked={isPicked(x)} />)}</ul>
        </section>
      ))}

      {p && (
        <section className="payments">
          <h3>Payments</h3>
          <p className="small">
            Budget <a className="mono" href={`https://explorer.solana.com/address/${p.budget}${p.cluster}`} target="_blank" rel="noreferrer">{short(p.budget)}</a> on {p.network}, {p.lockedUsdc} {p.currency} locked
            {" · "}<a href={`https://explorer.solana.com/tx/${p.openSignature}${p.cluster}`} target="_blank" rel="noreferrer">opened</a>
            {p.closeSignature && <>{" · "}<a href={`https://explorer.solana.com/tx/${p.closeSignature}${p.cluster}`} target="_blank" rel="noreferrer">closed</a></>}
          </p>
          {p.charges.map((c, i) => <ChargeRow key={i} c={c} budget={p.budget} cluster={p.cluster} />)}
        </section>
      )}

      <details className="fold">
        <summary>Pools CoinGecko returned ({view.pools.length})</summary>
        <ul>{view.pools.map((x, i) => <li key={i}>{x.name} on {x.dex} ({x.side}) · reserve {x.reserve}</li>)}</ul>
      </details>
      {view.decisions.length > 0 && (
        <details className="fold">
          <summary>Planner decisions ({view.decisions.length}) · quote {view.quoteUsdc} USDC</summary>
          <ul>{view.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul>
        </details>
      )}
      <details className="fold">
        <summary>All evidence ({obsCount} observations)</summary>
        <ul className="evidence">
          {Object.values(view.observations).map((o) => (
            <li key={o.id}><Chip id={o.id} o={o} onPick={setPick} /> {o.metric.replace(/_/g, " ")} = <span className="mono">{o.exact}</span> <span className="muted">· {sourceName(o)}</span></li>
          ))}
        </ul>
      </details>
      <p className="attrib">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a> and GeckoTerminal.</p>

      {pick && <Panel pick={pick} view={view} onClose={() => setPick(null)} />}
    </section>
  );
}
