"use client";
/**
 * Post-quantum exposure visuals (#146, REDD-057), drawn from the stored key trace:
 *   - Signatures to forge: one pip per required Ed25519 signature, the exact number beside it.
 *   - Key map: token -> control -> holder lanes. Depth separates the three layers only;
 *     it never encodes a value. A renounced control is a cut link.
 *   - Timeline: the network's dated milestones, the issuer's plan and this report's date.
 * 3D on screen by default (CSS 3D and SVG, no WebGL); 2D one click away, chosen with the same
 * browser key as the brief visuals; reduced motion and print get the settled 2D view.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { KeyControlRow, KeyExposureView } from "../src/view.ts";
import { dayLabel, forgeLabel, linkState, pips, PIP_CAP, timeline, tiles } from "../src/pqViz.ts";

type Mode = "3d" | "2d";
const MODE_KEY = "rr.briefVisuals";

function useMode(): [Mode, (m: Mode) => void] {
  const [mode, setMode] = useState<Mode>("3d");
  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(MODE_KEY); } catch { /* storage blocked */ }
    const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setMode(stored === "3d" || stored === "2d" ? stored : reduced ? "2d" : "3d");
  }, []);
  const pick = (m: Mode) => {
    setMode(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* storage blocked */ }
  };
  return [mode, pick];
}

/** Adds `is-in` once the element scrolls into view, which starts its one-off animation. */
function useReveal<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === "undefined") return setInView(true);
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setInView(true); io.disconnect(); } }, { threshold: 0, rootMargin: "0px 0px 15% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);
  return [ref, inView] as const;
}

const delay = (i: number): CSSProperties => ({ "--d": `${Math.min(i * 60, 600)}ms` }) as CSSProperties;

function Pips({ n }: { n: number | "none" | null }) {
  const { shown, more } = pips(n);
  if (!shown) return null;
  return (
    <span className="pq-pips" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => <i key={i} className="pq-pip" style={delay(i)} />)}
      {more > 0 && <span className="pq-more">+{more}</span>}
    </span>
  );
}

function Cite({ id }: { id?: string }) {
  return id ? <span className="xc-ids"> [{id}]</span> : null;
}

function Holder({ r }: { r: KeyControlRow }) {
  const state = linkState(r.forgeN);
  return (
    <div className={`pq-node pq-holder pq-${state}`}>
      <div className="pq-kind">{r.kind}</div>
      <div className="kx-addr">{r.holder}</div>
      {r.memberCount ? (
        <div className="pq-members" aria-label={`${r.memberCount} members`}>
          {Array.from({ length: Math.min(r.memberCount, PIP_CAP) }, (_, i) => (
            <i key={i} className={`pq-member${typeof r.forgeN === "number" && i < r.forgeN ? " is-needed" : ""}`} />
          ))}
          <span className="pq-mn">{typeof r.forgeN === "number" ? `${r.forgeN} of ${r.memberCount}` : `${r.memberCount} members`}</span>
        </div>
      ) : null}
      <div className="pq-forge"><Pips n={r.forgeN} /><strong>{forgeLabel(r.forgeN)}</strong></div>
    </div>
  );
}

function KeyMap({ rows, title }: { rows: KeyControlRow[]; title: string }) {
  const [ref, inView] = useReveal<HTMLDivElement>();
  if (!rows.length) return null;
  return (
    <figure className={`pq-map${inView ? " is-in" : ""}`} ref={ref}>
      <figcaption>{title}</figcaption>
      <div className="pq-stage">
        <div className="pq-plane">
          <div className="pq-cols" aria-hidden="true"><span>Token</span><span>Control</span><span>Held by · signatures to forge</span></div>
          {rows.map((r, i) => {
            const state = linkState(r.forgeN);
            return (
              <div key={r.id + i} className="pq-lane" style={delay(i)}>
                <div className="pq-node pq-token">{r.scope === "program" ? "Program" : "This token"}</div>
                <span className={`pq-link pq-${state}`} aria-hidden="true" />
                <div className="pq-node pq-control">{r.label}<Cite id={r.id} /></div>
                <span className={`pq-link pq-${state}`} aria-hidden="true">{state === "cut" ? <em>cut</em> : null}</span>
                <Holder r={r} />
              </div>
            );
          })}
        </div>
      </div>
    </figure>
  );
}

function Timeline({ data }: { data: KeyExposureView }) {
  const [ref, inView] = useReveal<HTMLDivElement>();
  const items = timeline(data);
  if (!items.length) return null;
  return (
    <figure className={`pq-time${inView ? " is-in" : ""}`} ref={ref}>
      <figcaption>How far off protection is <span className="xc-why">dated register, <a href={data.network.url} target="_blank" rel="noreferrer">Solana Foundation, {dayLabel(data.network.published)}</a></span></figcaption>
      <div className="pq-axis" aria-hidden="true"><i className="pq-axis-line" />{items.map((m, i) => <i key={i} className={`pq-dot pq-${m.kind}`} style={{ left: `${m.pos}%`, ...delay(i) } as CSSProperties} />)}</div>
      <ol className="pq-events">
        {items.map((m, i) => (
          <li key={i} className={`pq-${m.kind}`} style={delay(i)}>
            <time dateTime={m.date}>{dayLabel(m.date)}</time> {m.url ? <a href={m.url} target="_blank" rel="noreferrer">{m.label}</a> : m.label}
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function PqVisuals({ data }: { data: KeyExposureView }) {
  const [mode, setMode] = useMode();
  const [ref, inView] = useReveal<HTMLDivElement>();
  const token = data.rows.filter((r) => r.scope === "token");
  const programs = data.rows.filter((r) => r.scope === "program");
  return (
    <div className={`pq-viz pq-mode-${mode}`}>
      <div className="pq-toggle" role="group" aria-label="Visual style">
        {(["3d", "2d"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "3d" ? "3D / Motion" : "Traditional (2D)"}</button>
        ))}
      </div>
      <div className={`pq-tiles${inView ? " is-in" : ""}`} ref={ref}>
        {tiles(data).map((t, i) => (
          <div key={t.key} className={`pq-tile pq-${linkState(t.value)}`} style={delay(i)}>
            <div className="pq-tile-label">{t.label}</div>
            <div className="pq-tile-value"><Pips n={t.value} /><strong>{t.text}</strong><Cite id={t.id} /></div>
            <div className="xc-why">{t.note}</div>
          </div>
        ))}
      </div>
      <KeyMap rows={token} title="Key map: who can change this token" />
      <KeyMap rows={programs} title="Programs it depends on (systemic)" />
      <Timeline data={data} />
    </div>
  );
}
