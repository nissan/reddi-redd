import type { Observation } from "../evidence/types.ts";
import type { EquityResult, Wrapper } from "./pack.ts";

const usd = (v: number | null) => (v === null ? "n/a" : `$${v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 })}`);
const sbps = (v: number | null) => (v === null ? "n/a" : `${v > 0 ? "+" : ""}${v} bps`);
const short = (s: string) => (s.length > 12 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s);

/** A wrapper with no onchain price says so in words; it is never shown as zero (issue #57, SC-026-03). */
export const NO_PRICE = "no CoinGecko price";
const price = (v: number | null) => (v === null ? NO_PRICE : usd(v));

export function controlsLine(w: Wrapper): string {
  const c = w.controls;
  if (!c.parsed) return "mint account not read";
  const parts: string[] = [c.program];
  if (c.permanentDelegate) parts.push("permanent delegate (issuer can move or burn)");
  if (c.pausable) parts.push(c.pausable.paused ? "**PAUSED**" : "pausable");
  if (c.scaledUi) parts.push(`multiplier ${c.scaledUi.multiplier}`);
  if (c.transferHook?.programId) parts.push("transfer hook active");
  if (c.freezeAuthority) parts.push("freeze authority set");
  return parts.join(", ");
}

export function sourceLine(o: Observation): string {
  const q = Object.entries(o.source.query).map(([k, v]) => `${k}=${v}`).join("&");
  const where = o.derivation ? `derived: ${o.derivation.formula} (${o.derivation.rounding})` : `${o.source.endpoint}${q ? "?" + q : ""} ${o.source.pointer}`;
  const val = o.value === null ? `unavailable (${o.coverage})` : `${String(o.value)} ${o.unit}`;
  const pay = o.source.payment
    ? ` · paid ${(Number(o.source.payment.amount) / 1e6).toFixed(6)} USDC over x402${o.source.payment.transaction ? ` ([tx](https://explorer.solana.com/tx/${o.source.payment.transaction}))` : ""}`
    : "";
  return `- **[${o.id}]** ${o.metric}${o.mint.startsWith("rwa:") ? "" : ` (${short(o.mint)})`} = ${val} · ${where} · retrieved ${o.source.retrievedAt}${o.observedAt ? ` · observed ${o.observedAt}` : ""} · sha256 ${o.source.snapshotDigest.slice(0, 12)}${o.source.synthetic ? " · SYNTHETIC FIXTURE" : ""}${pay}`;
}

/** Closest to the reference among priced, unpaused wrappers with enough liquidity; unpriced wrappers never qualify. */
export function closestWrapper(wrappers: Wrapper[]): Wrapper | undefined {
  return [...wrappers]
    .filter((w) => w.perShareUsd !== null && w.gapBps !== null && w.reserveUsd !== null && !w.thin && !w.controls.pausable?.paused)
    .sort((a, c) => Math.abs(a.gapBps!) - Math.abs(c.gapBps!) || c.reserveUsd! - a.reserveUsd!)[0];
}

export function renderEquity(r: EquityResult): string {
  const L: string[] = [];
  L.push(`# Tokenized stock brief: ${r.name}${r.symbol ? ` (${r.symbol})` : ""} on Solana`);
  if (r.synthetic) L.push("", "> **Synthetic fixture run.** Figures come from recorded synthetic responses for testing, not live market data.");
  if (r.warnings.length) {
    L.push("");
    for (const w of r.warnings) L.push(`> ⚠️ ${w}`);
  }
  if (r.session) L.push("", `- US market: **${r.session.label}** at ${r.session.newYork}; last close ${r.session.lastClose} (calendar ${r.session.calendar})`);
  if (r.reference) L.push(`- Reference: ${r.reference.label} ${usd(r.reference.priceUsd)} [${r.reference.observationId}]`);
  if (r.closeReference) L.push(`- Price at last close: ${usd(r.closeReference.priceUsd)} at ${r.closeReference.at} [${r.closeReference.observationId}]`);
  if (r.wrappers.length) {
    L.push("", "## Solana wrappers", "", "| Wrapper | Issuer | Price | Gap to reference | Gap to cheapest | Since close | Liquidity (rank) | Issuer controls | Evidence |", "|---|---|---|---|---|---|---|---|---|");
    for (const w of r.wrappers) {
      L.push(`| ${w.symbol || short(w.mint)} \`${short(w.mint)}\` | ${w.issuer ?? "unknown"} | ${price(w.perShareUsd)} | ${sbps(w.gapBps)} | ${sbps(w.gapToCheapestBps)} | ${sbps(w.driftSinceCloseBps)} | ${usd(w.reserveUsd)}${w.liquidityRank ? ` (#${w.liquidityRank})` : ""}${w.thin ? " thin" : ""} | ${controlsLine(w)} | ${w.observationIds.join(", ")} |`);
    }
    const best = closestWrapper(r.wrappers);
    if (best) L.push("", `Closest to the reference, not paused and with enough liquidity: **${best.symbol || best.mint}** from ${best.issuer ?? "an unknown issuer"} (${sbps(best.gapBps)}, ${usd(best.reserveUsd)} reserve). This is a comparison of evidence, not investment advice.`);
    L.push("", "Issuer controls such as a permanent delegate, pause switch and multiplier are standard for regulated tokenized stocks. They mean the issuer, not only the market, decides what happens to your tokens.");
  }
  L.push("", "## Evidence");
  for (const o of r.pack.observations) L.push(sourceLine(o));
  L.push("", "Data provided by [CoinGecko](https://www.coingecko.com/en/api) and GeckoTerminal; mint accounts read from Solana.");
  return L.join("\n") + "\n";
}
