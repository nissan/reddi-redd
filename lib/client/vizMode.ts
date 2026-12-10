/**
 * 3D / Motion view of the brief's visuals (#133, REDD-052). Pure rules so they are tested
 * without a browser: which view a reader starts in, and the geometry the motion renderers
 * draw. Every number here is derived from a cited observation's stored value; nothing is
 * interpolated into a figure a reader sees.
 */

export type VizMode = "3d" | "2d";

/** Where the reader's pick is kept in the browser. */
export const VIZ_MODE_KEY = "rr.briefVisuals";

/** A stored pick wins; otherwise 3D on screen, 2D for readers who prefer reduced motion. */
export function initialVizMode(stored: string | null | undefined, prefersReducedMotion: boolean): VizMode {
  if (stored === "3d" || stored === "2d") return stored;
  return prefersReducedMotion ? "2d" : "3d";
}

/** The DOM event a pick is broadcast on, so every visual on the page follows one pick (#149). */
export const VIZ_MODE_EVENT = "rr:viz-mode";

/**
 * One shared pick for every 3D / 2D toggle on a page (#149). Pure so it is tested without a
 * browser: `set` notifies every subscriber, `follow` takes a pick from elsewhere (another tab's
 * storage event) and ignores anything that is not "3d" or "2d".
 */
export function createVizModeStore(initial: VizMode = "3d") {
  let mode: VizMode = initial;
  const subs = new Set<(m: VizMode) => void>();
  const set = (m: VizMode) => {
    if (m === mode) return;
    mode = m;
    for (const fn of subs) fn(m);
  };
  return {
    get: () => mode,
    set,
    follow: (raw: string | null | undefined) => { if (raw === "3d" || raw === "2d") set(raw); },
    subscribe(fn: (m: VizMode) => void) { subs.add(fn); return () => { subs.delete(fn); }; },
  };
}

/** A 0..100 share clamped for drawing; null (no value) draws nothing. */
export function share(n: number | null): number {
  if (n === null || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

/**
 * Pool bar lengths as a percent of the largest pool, the same rule as the flat PoolBars:
 * at least 1% so a tiny pool still shows, one decimal place.
 */
export function poolLengths(values: Array<number | null>): number[] {
  const max = Math.max(0, ...values.map((v) => v ?? 0));
  return values.map((n) => (n === null || max <= 0 ? 0 : Math.max(1, Math.round((n / max) * 1000) / 10)));
}

/** stroke-dasharray for a ring segment of `percent` on a circle of radius r. */
export function ringDash(percent: number, r: number): { dash: number; gap: number; circumference: number } {
  const circumference = 2 * Math.PI * r;
  const dash = (share(percent) / 100) * circumference;
  return { dash, gap: circumference - dash, circumference };
}

/** The dial sweeps 240°: a score of 0 points at -120°, 100 at +120°. */
export const GAUGE_SWEEP = 240;
export function gaugeAngle(score: number | null): number {
  return -GAUGE_SWEEP / 2 + (share(score) / 100) * GAUGE_SWEEP;
}

/** SVG arc path on a dial centred at (cx, cy), from angle a0 to a1 (degrees, 0 = up, clockwise). */
export function dialArc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const pt = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy + r * Math.sin(rad)).toFixed(2)}`;
  };
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${pt(a0)} A ${r} ${r} 0 ${large} 1 ${pt(a1)}`;
}

/** Staggered start for the n-th element of a group, capped so long lists do not drag. */
export function stagger(i: number, stepMs = 70, capMs = 700): number {
  return Math.min(i * stepMs, capMs);
}
