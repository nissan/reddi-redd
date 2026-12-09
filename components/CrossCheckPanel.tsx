"use client";
/**
 * The Researcher's independent cross-check (#99): each CoinGecko figure recomputed from a free
 * source, the drift between them and the agreement. CoinGecko stays the figure the brief reports;
 * this panel says how far an independent source agrees, and which findings it marked.
 */
import type { CrossCheckView } from "../src/view.ts";

const LABEL = { aligned: "aligned", drift: "drift", conflict: "conflict", unverified: "unverified" } as const;

export function CrossCheckPanel({ data }: { data: CrossCheckView }) {
  const { tally } = data;
  return (
    <section className="xc" aria-labelledby="xc-title">
      <h2 id="xc-title">Cross-checked against independent sources</h2>
      <p className="xc-lede">
        CoinGecko is the source of every figure above. The Researcher recomputed what it could from {data.sources.join(", ")}:{" "}
        <span className="xc-pill xc-aligned">{tally.aligned} aligned</span>{" "}
        {tally.drift ? <><span className="xc-pill xc-drift">{tally.drift} drift</span>{" "}</> : null}
        {tally.conflict ? <><span className="xc-pill xc-conflict">{tally.conflict} conflict</span>{" "}</> : null}
        <span className="xc-pill xc-unverified">{tally.unverified} unverified</span>
      </p>
      {data.flagged.length > 0 && (
        <ul className="xc-flagged">
          {data.flagged.map((f, i) => (
            <li key={i}>
              <span className={`xc-pill xc-${f.level === "low" ? "conflict" : "drift"}`}>{f.level} confidence</span> <span className="xc-role">{f.role}</span> {f.text}
              <div className="xc-why">{f.reasons.join(" · ")}</div>
            </li>
          ))}
        </ul>
      )}
      <div className="xc-scroll">
        <table className="xc-table">
          <thead>
            <tr><th>Figure</th><th>CoinGecko</th><th>Independent</th><th>Source</th><th>Drift</th><th>Agreement</th></tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={i} className={`xc-row xc-${r.status}`} title={r.note}>
                <td className="xc-fig">
                  {r.metric}{r.pool ? <span className="xc-pool"> · pool {r.pool}</span> : null}
                  <div className="xc-ids">{r.ids.map((id) => `[${id}]`).join(" ")}</div>
                </td>
                <td data-label="CoinGecko">{r.coingecko}</td>
                <td data-label="Independent">{r.independent}</td>
                <td data-label="Source">{r.source}</td>
                <td data-label="Drift">{r.drift ?? "—"}</td>
                <td className="xc-agree"><span className={`xc-pill xc-${r.status}`}>{LABEL[r.status]}</span><div className="xc-why">{r.note}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
