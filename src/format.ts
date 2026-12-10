/**
 * Figures for reading (#58, SC-027-02). The brief shows "$684.9M" and "64.7%";
 * the citation behind it keeps the exact value, so nothing is lost by rounding
 * what the reader sees.
 */
import { closeEnough, proseNumbers, parseWritten, type Claim } from "./claims.ts";
import type { ObservationValue } from "./evidence/types.ts";

const SUFFIX: Array<[number, string]> = [
  [1e12, "T"],
  [1e9, "B"],
  [1e6, "M"],
  [1e3, "K"],
];

/** Trim trailing zeros after a decimal point: 1.50 -> 1.5, 2.0 -> 2. */
function trim(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** A number with thousands separators and at most `digits` decimals. */
function grouped(n: number, digits: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** Compact magnitude: 684887944 -> 684.9M, 1421195.76 -> 1.42M, 55952 -> 56K. */
export function compact(n: number): string {
  const abs = Math.abs(n);
  for (const [size, s] of SUFFIX) {
    if (abs >= size) {
      const v = n / size;
      const digits = Math.abs(v) >= 100 ? 1 : 2;
      return `${trim(v.toFixed(digits))}${s}`;
    }
  }
  return grouped(n, 2);
}

/** A price: four significant figures below $1, two decimals up to $1,000, compact above. */
function price(n: number): string {
  const abs = Math.abs(n);
  if (abs === 0) return "$0";
  if (abs < 1) return `$${trim(n.toPrecision(4))}`;
  if (abs < 1000) return `$${n.toFixed(2)}`;
  return `$${compact(n)}`;
}

/**
 * Format a value in its unit for reading. `metric` lets prices keep their
 * cents ("$0.2097") while totals compact ("$696.1M").
 */
/** "1 keys" reads as "1 key": a plural count unit loses its s for exactly one. */
const singular = (unit: string) => (/^[a-z]{3,}s$/.test(unit) && !/ss$/.test(unit) ? unit.slice(0, -1) : unit);

export function readable(value: ObservationValue, unit: string, metric = ""): string {
  if (value === null) return "unavailable";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "string") {
    if (unit === "authority") return value === "none" ? "none set" : value === "live" ? "set" : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) ? `set (${value.slice(0, 4)}…${value.slice(-4)})` : value;
    return value;
  }
  if (!Number.isFinite(value)) return String(value);
  switch (unit) {
    case "USD":
      return /price/.test(metric) ? price(value) : `${value < 0 ? "-" : ""}$${compact(Math.abs(value))}`;
    case "percent":
      return `${trim(value.toFixed(Math.abs(value) >= 10 ? 1 : 2))}%`;
    case "count":
      return grouped(Math.round(value), 0);
    case "score/100":
      return `${trim(value.toFixed(1))}/100`;
    default: {
      const scale = /\/(\d+)$/.exec(unit);
      if (scale) return `${trim(value.toFixed(1))}/${scale[1]}`;
      return `${grouped(value, 4)} ${value === 1 ? singular(unit) : unit}`;
    }
  }
}

/** Units whose figures are rewritten for reading; a plain-noun unit (keys, signatures, articles) is left as written. */
const REWRITTEN_UNIT = /^(?:USD|percent|count|score\/100|.*\/\d+)$/;

/** Units a model writes after a figure, and the unit each stands for. */
const WRITTEN_UNIT = /^(?:\s*(?:USD|US dollars|dollars|percent|per cent|score\/100|out of 100)(?![\w])|\s?%|\/100(?![\d]))/i;

/**
 * Rewrite the figures in a checked sentence for reading. Only a figure that
 * matches one of the sentence's checked claims is rewritten, using that claim's
 * unit, so the result says exactly what the checker passed, rounded for reading.
 * The unit word that follows ("696114402 USD") is folded into the figure.
 */
export function readableText(text: string, claims: Claim[], metricOf: (observationId: string) => string = () => ""): string {
  const figures = new Set(proseNumbers(text));
  if (!figures.size || !claims.length) return text;
  let out = "";
  let at = 0;
  const NUMBER = /(?<![\w.$-])-?\$?\d[\d,]*(?:\.\d+)?(?:[eE]-?\d+)?(?:\s?(?:thousand|million|billion|trillion)\b|bn\b|[kKMBT](?![\w]))?(?![\w])/g;
  for (const m of text.matchAll(NUMBER)) {
    const written = m[0];
    if (!figures.has(written)) continue;
    const n = parseWritten(written);
    const claim = claims.find((c) => closeEnough(n, c.value, written));
    // A count of things the sentence already names ("1 signature", "0 recent articles") reads fine
    // as written: adding the unit word would double it ("0 articles recent … articles").
    if (!claim || !REWRITTEN_UNIT.test(claim.unit)) continue;
    const start = m.index!;
    let end = start + written.length;
    const after = WRITTEN_UNIT.exec(text.slice(end));
    if (after) end += after[0].length;
    out += text.slice(at, start) + readable(claim.value, claim.unit, metricOf(claim.observationId));
    at = end;
  }
  return out + text.slice(at);
}
