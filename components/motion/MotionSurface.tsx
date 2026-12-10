"use client";
/**
 * 3D / Motion renderers for the brief's visuals (#133, REDD-052). The catalog data, its
 * validation and every binding are the package's (@redditech/reddi-ui); only six glance
 * renderers are swapped. Each motion renderer:
 *   - reads the same observations through the same bindings, and shows each figure as the
 *     same citation chip as the flat view, at its exact cited value (no counting up);
 *   - keeps the flat renderer beside it, hidden on screen and shown in print, so a printout
 *     is always the Traditional (2D) view;
 *   - falls back to the flat renderer if it fails to draw.
 * Depth is CSS 3D transforms and SVG only, so a phone adds no WebGL context beside the flow
 * view; animations play once when the visual scrolls into view (app/motion.css).
 */
import { Component as ReactComponent, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { briefOfModel, resolve, validate, type Component, type ComponentOf, type DataModel, type ValidateOptions, type ViewObservation } from "@redditech/reddi-ui";
import { AuditProvider, Chip, numberOf, registry, usePick } from "@redditech/reddi-ui/react";
import { dialArc, gaugeAngle, GAUGE_SWEEP, poolLengths, ringDash, share, stagger } from "../../lib/client/vizMode.ts";

type Ctx = { model: DataModel; render: (id: string) => ReactNode };
type Name = Component["component"];
type Props<N extends Name> = { c: ComponentOf<N>; ctx: Ctx };
type Draw = (p: { c: Component; ctx: Ctx }) => ReactNode;

/** The package's own binding resolver, so 3D reads exactly what 2D reads. */
const obsAt = (model: DataModel, b: { "@path": string } | null | undefined): ViewObservation | undefined =>
  b ? (resolve(model, b["@path"]) as ViewObservation | undefined) : undefined;

/** "Most active deep pool: JUP / SOL on meteora, asset on ..." -> "JUP / SOL on meteora" (same rule as the flat PoolBars). */
function poolLabel(o: ViewObservation | undefined, fallback: string): string {
  const note = o?.note?.trim();
  if (!note) return fallback;
  const afterColon = note.includes(":") ? note.slice(note.indexOf(":") + 1) : note;
  return afterColon.split(/[,.](?:\s|$)/)[0]!.trim() || fallback;
}

function Figure({ o }: { o: ViewObservation | undefined }) {
  const pick = usePick();
  if (!o) return <span className="muted">unavailable</span>;
  return <Chip id={o.id} o={o} value={o.readable} onPick={pick} />;
}

/** Adds `is-in` once the element scrolls into view, which starts its CSS animations. */
function useReveal<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === "undefined") return setInView(true);
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setInView(true);
        io.disconnect();
      }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);
  return [ref, inView] as const;
}

const delay = (ms: number): CSSProperties => ({ "--d": `${ms}ms` }) as CSSProperties;

function PoolBars3D({ c, ctx }: Props<"PoolBars">) {
  const [ref, inView] = useReveal<HTMLElement>();
  const rows = c.items.map((b) => obsAt(ctx.model, b));
  const lengths = poolLengths(rows.map((o) => numberOf(o)));
  const total = obsAt(ctx.model, c.total);
  return (
    <section ref={ref} className={`m3-pools${inView ? " is-in" : ""}`}>
      <h3>Where the liquidity sits</h3>
      {/* A row of towers, each as tall as its pool's share of the largest; the legend carries the cited figures. */}
      <div className="m3-city-stage" aria-hidden="true">
        <div className="m3-city">
          {rows.map((o, i) => (
            <div key={o?.id ?? i} className="m3-tower" style={{ ...delay(stagger(i)), "--h": lengths[i] } as CSSProperties}>
              <div className="m3-box"><i className="m3-face m3-front" /><i className="m3-face m3-side" /><i className="m3-face m3-top" /></div>
              <span className="m3-tower-n">{i + 1}</span>
            </div>
          ))}
        </div>
      </div>
      <ol className="m3-pool-list">
        {rows.map((o, i) => (
          <li key={o?.id ?? i} style={delay(stagger(i, 35, 420))}>
            <span className="m3-pool-n">{i + 1}</span><span className="m3-pool-name">{poolLabel(o, `Pool ${i + 1}`)}</span> <Figure o={o} />
          </li>
        ))}
      </ol>
      {total && <p className="muted small">Returned pools total <Figure o={total} /> (counts both sides of each pool, so it overstates this token's own liquidity).</p>}
    </section>
  );
}

const RING_LAYERS = 10;

function Ring({ rings }: { rings: Array<{ r: number; pct: number; tone: string }> }) {
  // Identical SVG layers offset down and right give the ring thickness; the face stays flat-on so arc angles are true.
  return (
    <div className="m3-ring" aria-hidden="true">
      {Array.from({ length: RING_LAYERS }, (_, layer) => (
        <svg key={layer} viewBox="0 0 120 120" className={layer === RING_LAYERS - 1 ? "m3-ring-face" : "m3-ring-side"} style={{ "--z": `${layer * 1.6}px` } as CSSProperties}>
          {rings.map(({ r, pct, tone }) => {
            const { dash, gap } = ringDash(pct, r);
            return (
              <g key={r}>
                <circle cx="60" cy="60" r={r} className="m3-ring-track" />
                <circle cx="60" cy="60" r={r} className={`m3-ring-arc ${tone}`} strokeDasharray={`${dash} ${gap}`} transform="rotate(-90 60 60)" />
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}

function HolderConcentration3D({ c, ctx }: Props<"HolderConcentration">) {
  const [ref, inView] = useReveal<HTMLElement>();
  const top10 = obsAt(ctx.model, c.top10);
  const largest = obsAt(ctx.model, c.largest);
  const holders = obsAt(ctx.model, c.holders);
  const rings = [{ r: 48, pct: share(numberOf(top10)), tone: "m3-amber" }];
  if (largest) rings.push({ r: 34, pct: share(numberOf(largest)), tone: "m3-coral" });
  return (
    <section ref={ref} className={`m3-holders${inView ? " is-in" : ""}`}>
      <h3>Who holds the supply</h3>
      <div className="m3-holders-body">
        <div className="m3-ring-stage"><Ring rings={rings} /></div>
        <ul className="m3-legend">
          <li><i className="m3-key m3-amber" />Top ten holders <span className="muted small">(outer ring)</span> <Figure o={top10} /></li>
          {c.largest && <li><i className="m3-key m3-coral" />Largest single holder <span className="muted small">(inner ring)</span> <Figure o={largest} /></li>}
          {holders && <li className="muted small">Holders: <Figure o={holders} /></li>}
        </ul>
      </div>
    </section>
  );
}

function ScoreGauge3D({ c, ctx }: Props<"ScoreGauge">) {
  const [ref, inView] = useReveal<HTMLElement>();
  const o = obsAt(ctx.model, c.score);
  const n = numberOf(o);
  const angle = gaugeAngle(n);
  const half = GAUGE_SWEEP / 2;
  return (
    <section ref={ref} className={`m3-score${inView ? " is-in" : ""}`}>
      <div className="m3-dial-stage">
        <svg viewBox="0 0 120 104" className="m3-dial" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n ?? undefined} aria-label={c.label ?? o?.metric ?? "score"}>
          <path d={dialArc(60, 62, 46, -half, half)} className="m3-dial-track" />
          {n !== null && n > 0 && <path d={dialArc(60, 62, 46, -half, angle)} className="m3-dial-value" pathLength={100} />}
          {[0, 25, 50, 75, 100].map((t) => {
            const a = ((gaugeAngle(t) - 90) * Math.PI) / 180;
            return <line key={t} x1={60 + 54 * Math.cos(a)} y1={62 + 54 * Math.sin(a)} x2={60 + 58 * Math.cos(a)} y2={62 + 58 * Math.sin(a)} className="m3-dial-tick" />;
          })}
          <g className="m3-needle" style={{ "--a": `${angle}deg` } as CSSProperties}>
            <path d="M 58 62 L 60 22 L 62 62 Z" />
          </g>
          <circle cx="60" cy="62" r="5" className="m3-hub" />
        </svg>
      </div>
      <div className="m3-score-text">
        <span className="m3-score-label">{c.label ?? (o?.metric ?? "score").replace(/_/g, " ")}</span>
        <Figure o={o} />
        {o?.note && <p className="muted small">{o.note}</p>}
      </div>
    </section>
  );
}

/** Same markup as the flat renderer, staged in depth by CSS (cards flip in, figures extrude). */
function staged<N extends Name>(name: N, className: string) {
  const Flat = registry[name] as unknown as Draw;
  return function Staged({ c, ctx }: Props<N>) {
    const [ref, inView] = useReveal<HTMLDivElement>();
    return <div ref={ref} className={`${className}${inView ? " is-in" : ""}`}><Flat c={c as Component} ctx={ctx} /></div>;
  };
}

const MOTION: Partial<Record<Name, Draw>> = {
  PoolBars: PoolBars3D as unknown as Draw,
  HolderConcentration: HolderConcentration3D as unknown as Draw,
  ScoreGauge: ScoreGauge3D as unknown as Draw,
  ResultHero: staged("ResultHero", "m3-hero") as unknown as Draw,
  FigureTiles: staged("FigureTiles", "m3-tiles") as unknown as Draw,
  AuthorityChecks: staged("AuthorityChecks", "m3-badges") as unknown as Draw,
};

/** The component names that have a 3D / Motion renderer. */
export const MOTION_COMPONENTS = Object.keys(MOTION) as Name[];

class OrFlat extends ReactComponent<{ flat: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.flat : this.props.children;
  }
}

/**
 * Draw a validated surface with the motion renderers. Invalid data shows `fallback` (the flat
 * surface), exactly as the package's Surface does, so 3D never shows what 2D would refuse.
 */
export function MotionSurface({ components, model, fallback, validateOptions, bare = false }: { components: unknown; model: DataModel; fallback: ReactNode; validateOptions?: ValidateOptions; bare?: boolean }) {
  const result = useMemo(() => validate(components, model, validateOptions), [components, model, validateOptions]);
  if (!result.ok) return <>{fallback}</>;
  const byId = new Map<string, Component>(result.components.map((c) => [c.id, c]));
  const render = (id: string): ReactNode => {
    const c = byId.get(id);
    if (!c) return null;
    const Flat = registry[c.component] as unknown as Draw;
    const Motion = MOTION[c.component];
    const ctx = { model, render };
    if (!Motion) return <Flat c={c} ctx={ctx} />;
    const flat = <Flat c={c} ctx={ctx} />;
    return (
      <>
        <div className="viz-3d"><OrFlat flat={flat}><Motion c={c} ctx={ctx} /></OrFlat></div>
        <div className="viz-print-2d">{flat}</div>
      </>
    );
  };
  const onlyBrief = byId.get("root")?.component === "DueDiligenceBrief";
  return (
    <OrFlat flat={fallback}>
      <AuditProvider view={briefOfModel(model)}>
        {onlyBrief ? render("root") : <section className={`brief2 rui-surface${bare ? " rui-bare" : ""}`}>{render("root")}</section>}
      </AuditProvider>
    </OrFlat>
  );
}
