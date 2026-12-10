"use client";
/**
 * Control keys and post-quantum exposure (#111): every key that can change the token, directly
 * and through multisigs and program upgrades, read from Solana mainnet. An exposure indicator,
 * not a prediction or a safety verdict.
 */
import { POST_QUANTUM_FRAMING, POST_QUANTUM_TITLE } from "../src/postQuantumText.ts";
import type { KeyExposureView } from "../src/view.ts";
import { PqVisuals } from "./PqVisuals.tsx";

const tone = (forge: string) => (forge.startsWith("1 ") ? "xc-conflict" : /^\d/.test(forge) ? "xc-drift" : forge === "no Ed25519 path" ? "xc-aligned" : "xc-unverified");

export function KeyExposurePanel({ data }: { data: KeyExposureView }) {
  const token = data.rows.filter((r) => r.scope === "token");
  const programs = data.rows.filter((r) => r.scope === "program");
  const cite = (id?: string) => (id ? <span className="xc-ids"> [{id}]</span> : null);
  const table = (rows: typeof data.rows) => (
    <div className="xc-scroll">
      <table className="xc-table kx-table">
        <thead><tr><th>Control</th><th>Held by</th><th>Kind</th><th>Fewest to forge</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="xc-row" title={r.detail}>
              <td className="xc-fig">{r.label}<div className="xc-ids">[{r.id}]</div></td>
              <td data-label="Held by" className="kx-addr">{r.holder}</td>
              <td data-label="Kind">{r.kind}
                {r.members && (
                  <ul className="kx-members">
                    {r.members.map((m, j) => <li key={j} title={m.detail}><span className="kx-addr">{m.holder}</span> {m.kind}</li>)}
                  </ul>
                )}
              </td>
              <td className="xc-agree" data-label="Fewest to forge"><span className={`xc-pill ${tone(r.forge)}`}>{r.forge}</span><div className="xc-why">{r.detail}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className="xc kx" aria-labelledby="kx-title">
      <h2 id="kx-title">{POST_QUANTUM_TITLE}: the control keys behind it</h2>
      <p className="xc-lede kx-framing"><em>{POST_QUANTUM_FRAMING}</em></p>
      <p className="xc-lede">
        Every key that can change this token, read from Solana mainnet. On Solana an address is its Ed25519 public key, so each wallet here has already published its key.{" "}
        Fewest Ed25519 signatures to exercise one of the token&apos;s own controls:{" "}
        <span className={`xc-pill ${tone(data.minForged)}`}>{data.minForged}{data.partial ? " (upper bound)" : ""}</span>{cite(data.ids.minForged)}{" "}
        · Ed25519 wallet keys behind them: <strong>{data.exposedKeys}</strong>{cite(data.ids.exposed)}{" "}
        · post-quantum signers: <strong>{data.pqSigners}</strong>
      </p>
      <PqVisuals data={data} />
      <h3 className="kx-sub">Every control, in full</h3>
      {table(token)}
      {programs.length > 0 && (
        <>
          <h3 className="kx-sub">Programs it depends on <span className="xc-why">systemic: shared by every account on the program · fewest to upgrade one: {data.minForgedPrograms}</span></h3>
          {table(programs)}
        </>
      )}
      <ul className="kx-notes">
        <li>
          <strong>Issuer&apos;s plan</strong>{cite(data.ids.plan)}:{" "}
          {data.teamPlan
            ? <>{data.teamPlan.team}, {data.teamPlan.published}: {data.teamPlan.summary} <a href={data.teamPlan.url} target="_blank" rel="noreferrer">source</a></>
            : <>no post-quantum plan from this token&apos;s team found by web search as of 10 Dec 2026.</>}
        </li>
        {data.coingecko && (
          <li>
            <strong>CoinGecko News and Insights</strong>: post-quantum mentions for this coin {data.coingecko.news}{cite(data.ids.news)}, insights {data.coingecko.insights}{cite(data.ids.insights)}, Solana network {data.coingecko.networkNews}{cite(data.ids.networkNews)}. A mention is not a plan.
            {data.coingecko.articles.length > 0 && (
              <ul className="kx-members">
                {data.coingecko.articles.map((a, i) => <li key={i}>{a.date} · {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.title}</a> : a.title}{a.source ? ` (${a.source})` : ""}</li>)}
              </ul>
            )}
            {data.coingecko.channels.length > 0 && <div className="xc-why kx-caveat">Team channels on CoinGecko{cite(data.ids.channels)}: {data.coingecko.channels.map((u, i) => <span key={i}>{i ? ", " : ""}<a href={u} target="_blank" rel="noreferrer">{u.replace(/^https?:\/\//, "")}</a></span>)}</div>}
          </li>
        )}
        <li><strong>Network</strong>: {data.network.summary} <a href={data.network.url} target="_blank" rel="noreferrer">Solana Foundation, {data.network.published}</a></li>
        <li><strong>Post-quantum verifiers live on mainnet</strong>{cite(data.ids.verifiers)}: {data.verifiersLive.length ? data.verifiersLive.join("; ") : "none of the known Falcon-512, ML-DSA-44, Winternitz and XMSS verifier programs"}.</li>
      </ul>
      <p className="xc-why kx-caveat">{data.note}</p>
    </section>
  );
}
