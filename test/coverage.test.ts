/**
 * Issue #113 (REDD-048): more of CoinGecko per specialist, and CoinGecko as the check on our own figures.
 * Scenarios SC-048-01 to SC-048-06 against the synthetic fixtures (scripts/fixtures/make_coingecko.py).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import type { EvidencePack, Observation } from "../src/evidence/types.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { liquidityPack, marketPack, safetyPack } from "../src/packs.ts";
import { plan } from "../src/planner.ts";
import { DEVNET_FLOOR } from "../src/tariff.ts";
import { confidenceOf, crossCheck } from "../src/verify/crosscheck.ts";
import type { IndependentSources, SourceResponse } from "../src/verify/sources.ts";
import { checkHoldings, compareBalances, SYNTHETIC_OWNER, SYNTHETIC_WALLET } from "../src/holdings.ts";
import { equityPack } from "../src/equity/pack.ts";
import { FixtureMintReader } from "../src/equity/mint.ts";

const ROOT = join(import.meta.dirname, "..");
const DIR = join(ROOT, "fixtures", "coingecko");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;
const LISTED = MINTS.acme_protocol_listed!;
const MINT_ONLY = MINTS.acme_meme_mint_only!;
const client = () => new CoinGeckoClient(new FixtureTransport(DIR));

async function asset(c: CoinGeckoClient, mint: string) {
  const r = await resolve(c, mint);
  if (r.kind !== "candidates") throw new Error("expected candidates");
  return confirm(c, r.candidates[0]!, "mint");
}
const by = (p: EvidencePack, metric: string) => p.observations.find((o) => o.metric === metric);
const val = (p: EvidencePack, metric: string) => by(p, metric)?.value;

const none = (source: SourceResponse["source"]): SourceResponse =>
  ({ source, endpoint: "x", query: {}, status: 0, body: null, retrievedAt: "2026-12-10T00:00:00Z", digest: "0".repeat(64), synthetic: true, error: "down" });
const down: IndependentSources = {
  jupiterPrice: async () => none("jupiter"), jupiterToken: async () => none("jupiter-tokens"), dexPairs: async () => none("dexscreener"),
  tokenSupply: async () => none("solana-rpc"), largestAccounts: async () => none("solana-rpc"),
  pythFeeds: async () => none("pyth"), pythLatest: async () => none("pyth"),
};

test("SC-048-01: the index lists every endpoint the client calls, with its tier and use", () => {
  const doc = readFileSync(join(ROOT, "docs", "COINGECKO-API.md"), "utf8");
  const src = readFileSync(join(ROOT, "src", "evidence", "coingecko.ts"), "utf8");
  // Every path template in the client, with ${...} parts generalised, appears in the index.
  const paths = [...src.matchAll(/this\.get\([`"]([^`"]+)[`"]/g)].map((m) => m[1]!);
  assert.ok(paths.length >= 25, `found ${paths.length} client paths`);
  const shape = (p: string) => p.replace(/\$\{[^}]+\}/g, "*").replace(/\{[^}]+\}/g, "*").replace(/\/\*\/?/g, "/*/").replace(/\/+$/, "");
  const indexed = [...doc.matchAll(/`(\/[^`\s]+)`/g)].map((m) => shape(m[1]!));
  // A "*" in the index stands for one path segment (e.g. {tf} covers the client's "day").
  const matches = (d: string, p: string) => new RegExp(`^${d.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+")}$`).test(p);
  for (const p of paths) assert.ok(indexed.some((d) => matches(d, shape(p))), `index is missing ${p} (${shape(p)})`);
  assert.match(doc, /Tier key/);
  assert.match(doc, /Where CoinGecko is the check on our own work/);
});

test("SC-048-02: Safety reads the whole token info response with no extra call for it", async () => {
  const c = client();
  const a = await asset(c, LISTED);
  const calls: string[] = [];
  c.onCall = (p) => calls.push(p);
  const s = await safetyPack(c, a);
  assert.equal(val(s, "honeypot_flag"), "no");
  assert.equal(val(s, "developer_holding_share"), 0.8);
  assert.equal(val(s, "holders_11_20_share"), 9.1);
  assert.equal(val(s, "gt_score_holders"), 71.2);
  assert.equal(val(s, "gt_verified"), true);
  // Token info once, the holders chart once; nothing else.
  assert.deepEqual(calls.sort(), [`/onchain/networks/solana/tokens/${LISTED}/holders_chart`, `/onchain/networks/solana/tokens/${LISTED}/info`]);
  // Honeypot flag drives the deep Safety pass (and is reported, not hidden).
  const m = await asset(client(), MINT_ONLY);
  const base = await safetyPack(client(), m);
  assert.equal(val(base, "honeypot_flag"), "yes");
  assert.equal(val(base, "launchpad_graduated"), true);
  const p = plan(m, base, DEVNET_FLOOR, 1_000_000);
  assert.ok(p.decisions.some((d) => /honeypot/.test(d)), p.decisions.join(" | "));
});

test("SC-048-03: new Analyst endpoints become cited observations", async () => {
  const c = client();
  const a = await asset(c, LISTED);
  const [m, l, s] = await Promise.all([marketPack(c, a), liquidityPack(c, a), safetyPack(c, a)]);
  // Market: aggregate on-chain figures, 30-day trend, supply breakdown, tickers, insights, fear and greed.
  assert.equal(val(m, "onchain_price"), 0.4215);
  assert.equal(val(m, "price_30d_change"), -17.46);
  assert.deepEqual(by(m, "price_30d_change")!.derivation!.inputs.length, 2);
  assert.equal(val(m, "non_circulating_supply"), 300000000);
  assert.equal(val(m, "largest_locked_wallet"), "Acme Treasury");
  assert.equal(val(m, "largest_locked_wallet_share"), 45);
  assert.equal(val(m, "locked_wallet_anomalies"), 1);
  assert.equal(val(m, "ticker_venues"), 3);
  assert.equal(val(m, "top_venue"), "Synthex", "an anomalous ticker is never named the busiest venue");
  assert.equal(val(m, "top_venue_volume_share"), 60, "flagged tickers are left out of the volume share");
  assert.equal(val(m, "stale_or_anomalous_tickers"), 2);
  assert.match(String(val(m, "coingecko_insights")), /treasury proposal passes/);
  assert.match(String(val(m, "coingecko_insights")), /withheld/, "an insight that reads like an instruction is withheld");
  assert.equal(val(m, "fear_and_greed"), 44);
  assert.equal(val(m, "fear_and_greed_label"), "fear");
  // Liquidity: total reserve, unique traders, anomalous share, top traders.
  assert.equal(val(l, "onchain_total_reserve"), 1620000);
  assert.equal(val(l, "pool_unique_traders_24h"), 640);
  assert.equal(by(l, "pool_locked_liquidity")!.coverage, "null");
  assert.equal(val(l, "anomalous_volume_share"), 50);
  assert.equal(val(l, "top_trader_realized_pnl"), 182000.5);
  assert.equal(val(l, "top_traders_still_holding"), 2);
  // Safety: holder trend over the week.
  assert.equal(val(s, "holder_count_7d_start"), 17900);
  assert.equal(val(s, "holder_count_7d_end"), 18432);
  assert.equal(val(s, "holder_count_7d_change"), 2.97);
  // Every new observation names its endpoint and pointer.
  for (const o of [...m.observations, ...l.observations, ...s.observations]) assert.ok(o.source.endpoint && o.source.pointer !== undefined, o.id);
  // Mint-only token: on-chain candles for the trend, large LP removals from the PumpSwap pool.
  const c2 = client();
  const a2 = await asset(c2, MINT_ONLY);
  const [m2, l2] = await Promise.all([marketPack(c2, a2), liquidityPack(c2, a2)]);
  assert.equal(val(m2, "price_30d_change"), 83);
  assert.equal(val(l2, "lp_large_removals_7d"), 2, "the removal three weeks ago is outside the window");
  assert.equal(val(l2, "lp_large_removals_7d_usd"), 63000.5);
  assert.equal(by(l2, "lp_large_removals_7d")!.poolAddress, a2.pools.find((p) => p.dex === "pumpswap")!.address);
});

test("SC-048-04: CoinGecko checks our own figures, and a conflict lowers confidence without hiding the finding", async () => {
  const c = client();
  const a = await asset(c, LISTED);
  // Liquidity: GeckoTerminal's total reserve is reported, but not compared with our summed reserve (different measures).
  const l = await liquidityPack(c, a);
  assert.equal(val(l, "onchain_total_reserve"), 1620000);
  const rl = await crossCheck(l, a, down);
  assert.equal(rl.checks.filter((k) => k.subject === "ours").length, 0, "our summed reserve is not graded against total_reserve_in_usd");
  // Market: the deepest pool's price and our circulating share, both aligned with CoinGecko.
  const m = await marketPack(c, a);
  const rm = await crossCheck(m, a, down);
  assert.deepEqual(rm.checks.filter((k) => k.subject === "ours").map((k) => [k.metric, k.status]).sort(),
    [["circulating_share", "aligned"], ["pool_price", "aligned"]]);
  // Move CoinGecko's on-chain price far from our pool price: conflict, and a finding citing our pool price is low confidence.
  const ref = by(m, "onchain_price")!;
  const skewed: EvidencePack = { ...m, observations: m.observations.map((o): Observation => (o.id === ref.id ? { ...o, value: (o.value as number) * 2 } : o)) };
  const r2 = await crossCheck(skewed, a, down);
  const bad = r2.checks.find((k) => k.subject === "ours" && k.metric === "pool_price")!;
  assert.equal(bad.status, "conflict");
  const price = by(m, "pool_price")!;
  const finding = { text: `Pool price [${price.id}]`, claims: [{ observationId: price.id, value: price.value as number, unit: "USD" }], status: "ok" as const, reasons: [] };
  assert.equal(confidenceOf(finding, r2.checks, r2.pack.observations)?.level, "low");
});

test("SC-048-05: refused or unsupported endpoints are missing with a reason, and the pack still builds", async () => {
  const c = client();
  const a = await asset(c, LISTED);
  const l = await liquidityPack(c, a);
  const lp = by(l, "lp_large_removals_7d")!;
  assert.equal(lp.value, null);
  assert.match(lp.note!, /PumpSwap and Meteora DAMM v2/);
  const c2 = client();
  const a2 = await asset(c2, MINT_ONLY);
  const [l2, s2, m2] = await Promise.all([liquidityPack(c2, a2), safetyPack(c2, a2), marketPack(c2, a2)]);
  assert.equal(by(l2, "anomalous_volume_share")!.coverage, "unavailable_plan");
  assert.equal(by(s2, "holder_count_7d_change")!.coverage, "unavailable_plan");
  // No coin listing: no supply breakdown, tickers or insights calls, and no guessed values.
  assert.equal(by(m2, "non_circulating_supply"), undefined);
  assert.equal(by(m2, "onchain_market_cap")!.coverage, "null");
  // Notes on unavailable observations carry no digits a specialist could repeat as an uncited number.
  for (const o of [...l2.observations, ...s2.observations, ...m2.observations].filter((x) => x.value === null && x.note))
    assert.doesNotMatch(o.note!, /\d/, `${o.id} ${o.note}`);
});

test("SC-048-06: existing evidence IDs keep their meaning", async () => {
  const c = client();
  const a = await asset(c, LISTED);
  const [m, l, s] = await Promise.all([marketPack(c, a), liquidityPack(c, a), safetyPack(c, a)]);
  // The metrics at M1..M13, L1..L6 and S1..S5 as they were before #113.
  assert.deepEqual(m.observations.slice(0, 13).map((o) => o.metric), ["coingecko_coin_id", "price", "market_cap", "volume_24h", "price_change_24h",
    "pool_price", "pool_price_change_24h", "circulating_supply", "total_supply", "max_supply", "fully_diluted_valuation", "circulating_share", "coingecko_categories"]);
  assert.deepEqual(l.observations.slice(0, 6).map((o) => o.metric), ["pool_reserve", "pool_volume_24h", "pool_buys_24h", "pool_sells_24h", "pool_reserve", "returned_pools_reserve_total"]);
  assert.deepEqual(s.observations.slice(0, 5).map((o) => o.metric), ["mint_authority", "freeze_authority", "holder_count", "top10_holder_share", "gt_score"]);
});

test("UC-048 holdings: CoinGecko's wallet balances check the RPC read", async () => {
  const r = await checkHoldings(client(), SYNTHETIC_WALLET, 5, SYNTHETIC_OWNER);
  const b = r.coingeckoBalances!;
  assert.equal(b.status, "drift");
  assert.equal(b.compared, 2);
  assert.equal(b.notInCoinGecko, 1);
  assert.deepEqual(b.differing.map((d) => [d.driftPercent]), [[-2]]);
  // Without an owner (or with a refusal) nothing is invented.
  assert.equal((await checkHoldings(client(), SYNTHETIC_WALLET)).coingeckoBalances, undefined);
  assert.equal(compareBalances(SYNTHETIC_WALLET, { status: 403, body: null }).status, "unverified");
});

test("UC-048 tokenized stocks: venues and issuer scale are appended to the equity pack", async () => {
  const RWA = join(ROOT, "fixtures", "rwa");
  const r = await equityPack(new CoinGeckoClient(new FixtureTransport(RWA)), new FixtureMintReader(RWA, true, "2026-12-05T15:00:00Z"), "acme-corp");
  const o = (metric: string) => r.pack.observations.filter((x) => x.metric === metric);
  assert.equal(o("rwa_ticker_venues")[0]!.value, 2);
  assert.equal(o("rwa_top_venue")[0]!.value, "Synthex");
  const caps = o("issuer_market_cap");
  assert.ok(caps.some((x) => x.value === 752085126.66));
  // Each issuer figure is attached to its wrapper.
  const x = r.wrappers.find((w) => w.issuer?.startsWith("Backed"))!;
  assert.ok(caps.some((c) => x.observationIds.includes(c.id)));
});

test("SC-048-05: a transport error on an added endpoint costs only that figure", async () => {
  const inner = new FixtureTransport(DIR);
  const flaky = { get: (path: string, q?: Record<string, string>) => (/top_traders|holders_chart|\/global$/.test(path) ? Promise.reject(new Error("socket hang up")) : inner.get(path, q)) };
  const c = new CoinGeckoClient(flaky);
  const a = await asset(c, LISTED);
  const [m, l, s] = await Promise.all([marketPack(c, a), liquidityPack(c, a), safetyPack(c, a)]);
  assert.equal(by(l, "top_trader_realized_pnl")!.coverage, "denied");
  assert.equal(by(s, "holder_count_7d_change")!.coverage, "denied");
  assert.equal(by(m, "fear_and_greed")!.coverage, "denied");
  assert.equal(val(l, "anomalous_volume_share"), 50, "the other figures still arrive");
});
