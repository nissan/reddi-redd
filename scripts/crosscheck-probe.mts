/**
 * Live probe of the independent sources (#99): read-only, no spend (optional PYTH_API_KEY / JUPITER_API_KEY from env), no CoinGecko call.
 * Runs the real cross-checker over a placeholder pack for one mint and prints the independent
 * values it obtained, so the parsers can be checked against today's Jupiter, DexScreener, Pyth
 * and Solana RPC responses. CoinGecko values in the placeholder pack are 1, so drift is meaningless.
 *
 *   npx tsx scripts/crosscheck-probe.ts [mint] [symbol]
 */
import type { ConfirmedAsset, EvidencePack, Observation } from "../src/evidence/types.ts";
import { crossCheck } from "../src/verify/crosscheck.ts";
import { HttpSources } from "../src/verify/sources.ts";

const mint = process.argv[2] ?? "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const symbol = process.argv[3] ?? "JUP";
const sources = new HttpSources({
  rpcUrl: process.env.REDD_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com",
  timeoutMs: 10_000,
  ...(process.env.PYTH_API_KEY ? { pythApiKey: process.env.PYTH_API_KEY } : {}),
  ...(process.env.PYTH_HERMES_URL ? { pythUrl: process.env.PYTH_HERMES_URL } : {}),
  ...(process.env.JUPITER_API_KEY ? { jupiterApiKey: process.env.JUPITER_API_KEY } : {}),
});

const dex = await sources.dexPairs(mint);
const pools = (Array.isArray(dex.body) ? (dex.body as Array<{ pairAddress?: string }>) : []).slice(0, 2).map((p) => p.pairAddress!).filter(Boolean);
console.log(`DexScreener: HTTP ${dex.status}, ${Array.isArray(dex.body) ? dex.body.length : 0} pairs; probing pools ${pools.join(", ")}`);

const src = { endpoint: "placeholder", query: {}, pointer: "", retrievedAt: new Date().toISOString(), snapshotDigest: "0".repeat(64), synthetic: true };
let n = 0;
const o = (role: string, metric: string, unit: string, poolAddress?: string): Observation =>
  ({ id: `${role[0]!.toUpperCase()}${++n}`, chain: "solana", mint, metric, unit, value: 1, coverage: "present", source: src, ...(poolAddress ? { poolAddress } : {}) });
const asset: ConfirmedAsset = { mint, name: symbol, symbol, pools: [], confirmedAt: src.retrievedAt, confirmedBy: "mint" };

n = 0;
const market: EvidencePack = { role: "market", mint, observations: [
  o("m", "price", "USD"), o("m", "price_change_24h", "percent"), o("m", "market_cap", "USD"), o("m", "volume_24h", "USD"),
  ...(pools[0] ? [o("m", "pool_price", "USD", pools[0]), o("m", "pool_price_change_24h", "percent", pools[0])] : []),
  o("m", "total_supply", "count"), o("m", "fully_diluted_valuation", "USD"),
] };
n = 0;
const liquidity: EvidencePack = { role: "liquidity", mint, observations: pools.flatMap((p) => [o("l", "pool_reserve", "USD", p), o("l", "pool_volume_24h", "USD", p), o("l", "pool_buys_24h", "count", p), o("l", "pool_sells_24h", "count", p)]) };
n = 0;
const safety: EvidencePack = { role: "safety", mint, observations: [o("s", "top10_holder_share", "percent"), o("s", "largest_holder_share", "percent")] };

let failures = 0;
for (const pack of [market, liquidity, safety]) {
  const r = await crossCheck(pack, asset, sources);
  console.log(`\n## ${pack.role}`);
  for (const k of r.checks) {
    if (k.status === "unverified") failures++;
    console.log(`${k.status === "unverified" ? "MISS" : "ok  "} ${k.metric}${k.poolAddress ? ` (${k.poolAddress.slice(0, 6)}…)` : ""} via ${k.source}: ${k.status === "unverified" ? k.note : k.independent}`);
  }
}
console.log(`\n${failures} figure(s) had no independent value.`);
