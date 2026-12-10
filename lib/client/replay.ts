/**
 * Replay pacing (issue #33): the real gaps between events, slowed by the chosen
 * speed, with every event on screen for at least `minMs` and long model waits
 * compressed into a labelled "thinking" pause that states the real duration.
 */
export interface Beat {
  /** Wait before showing this event, in ms of replay time. */
  delayMs: number;
  /** Set when a long real wait was compressed: the real duration, in ms. */
  compressedFromMs?: number;
}

export interface Pacing {
  speed: number; // 3, 2, 1, 0.5 or 0.25
  minMs?: number;
  /** Real gaps longer than this are treated as model think time and compressed. */
  thinkThresholdMs?: number;
  thinkShownMs?: number;
}

export function schedule(times: number[], p: Pacing): Beat[] {
  // Above 1x the floors shrink too, or the fixed pauses would cap how fast a replay can go.
  const up = Math.max(1, p.speed);
  const minMs = p.minMs ?? (p.speed < 1 ? 800 : 250 / up);
  const threshold = p.thinkThresholdMs ?? 3000;
  const shown = p.thinkShownMs ?? 2500 / up;
  return times.map((t, i) => {
    if (i === 0) return { delayMs: 0 };
    const real = Math.max(0, t - times[i - 1]!);
    if (real > threshold) return { delayMs: Math.max(minMs, shown), compressedFromMs: real };
    return { delayMs: Math.max(minMs, real / p.speed) };
  });
}

export function totalMs(beats: Beat[]): number {
  return beats.reduce((t, b) => t + b.delayMs, 0);
}
