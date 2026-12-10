/**
 * Live probe of the CoinGecko additions (#113): read-only, no spend beyond normal Analyst API credits.
 * Builds the Market, Liquidity and Safety packs for one mint against live CoinGecko and prints every
 * observation added by #113, then CoinGecko's checks of our own figures (no independent sources).
 * The key is read from COINGECKO_API_KEY and is never printed.
 *
 *   COINGECKO_PLAN=pro npx tsx scripts/coverage-probe.mts [mint ...]
 */
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { HttpTransport, type Plan } from "../src/evidence/transport.ts";
import type { EvidencePack } from "../src/evidence/types.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { liquidityPack, marketPack, safetyPack } from "../src/packs.ts";
import { crossCheck } from "../src/verify/crosscheck.ts";
import type { IndependentSources, SourceResponse } from "../src/verify/sources.ts";

const key = process.env.COINGECKO_API_KEY;
if (!key) throw new Error("set COINGECKO_API_KEY");
const mints = process.argv.slice(2).length ? process.argv.slice(2) : ["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"];
// Metrics that existed before #113, so only the new ones are printed.
const OLD = new Set(["coingecko_coin_id", "price", "market_cap", "volume_24h", "price_change_24h", "pool_price", "pool_price_change_24h",
  "circulating_supply", "total_supply", "max_supply", "fully_diluted_valuation", "circulating_share", "coingecko_categories",
  "pool_reserve", "pool_volume_24h", "pool_buys_24h", "pool_sells_24h", "returned_pools_reserve_total",
  "mint_authority", "freeze_authority", "holder_count", "top10_holder_share", "gt_score", "largest_holder_share"]);
const off = (source: SourceResponse["source"]): SourceResponse =>
  ({ source, endpoint: "off", query: {}, status: 0, body: null, retrievedAt: new Date().toISOString(), digest: "0".repeat(64), synthetic: false, error: "probe: independent sources off" });
const none: IndependentSources = {
  jupiterPrice: async () => off("jupiter"), jupiterToken: async () => off("jupiter-tokens"), dexPairs: async () => off("dexscreener"),
  tokenSupply: async () => off("solana-rpc"), largestAccounts: async () => off("solana-rpc"), pythFeeds: async () => off("pyth"), pythLatest: async () => off("pyth"),
};

for (const mint of mints) {
  const calls: string[] = [];
  const c = new CoinGeckoClient(new HttpTransport(key, (process.env.COINGECKO_PLAN as Plan) ?? "pro"));
  c.onCall = (path, status, ms) => calls.push(`${status} ${ms}ms ${path.replace(mint, "{mint}")}`);
  const r = await resolve(c, mint);
  if (r.kind !== "candidates") { console.log(mint, "not resolved:", r.kind); continue; }
  const asset = await confirm(c, r.candidates[0]!, "mint");
  console.log(`\n=== ${asset.symbol} ${mint} · pools: ${asset.pools.slice(0, 3).map((p) => p.dex).join(", ")}`);
  const packs: EvidencePack[] = await Promise.all([marketPack(c, asset), liquidityPack(c, asset), safetyPack(c, asset, { deep: true })]);
  for (const p of packs) {
    console.log(`-- ${p.role}: ${p.observations.length} observations`);
    for (const o of p.observations.filter((x) => !OLD.has(x.metric)))
      console.log(`  ${o.id} ${o.metric} = ${JSON.stringify(o.value)} ${o.unit} [${o.coverage}]${o.value === null && o.note ? ` · ${o.note}` : ""}`);
    const x = await crossCheck(p, asset, none);
    for (const k of x.checks.filter((k) => k.subject === "ours"))
      console.log(`  CHECK ${k.metric}: ours ${k.independent} vs CoinGecko ${k.coingecko} → ${k.drift ?? "-"} ${k.driftUnit ?? ""} ${k.status}`);
  }
  console.log("calls:\n  " + calls.join("\n  "));
}
