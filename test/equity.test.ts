import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { FixtureMintReader, issuerControls, RpcMintReader, redactUrl } from "../src/equity/mint.ts";
import { equityPack } from "../src/equity/pack.ts";
import { renderEquity } from "../src/equity/render.ts";
import { nyseSession } from "../src/equity/session.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "rwa");
const INDEX = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")) as { retrievedAt: string; mints: Record<string, string> };
const M = INDEX.mints;
const SATURDAY = "2026-12-05T15:00:00Z";
const MONDAY_OPEN = "2026-12-07T16:00:00Z"; // 11:00 ET

function setup(retrievedAt = SATURDAY) {
  const client = new CoinGeckoClient(new FixtureTransport(DIR, { retrievedAt }));
  return { client, mints: new FixtureMintReader(DIR, true, retrievedAt) };
}

test("SC-019-01: every Solana wrapper is compared and each figure resolves to evidence", async () => {
  const { client, mints } = setup();
  const r = await equityPack(client, mints, "acme-corp");
  assert.deepEqual(r.wrappers.map((w) => w.mint).sort(), [M.acme_xstock, M.acme_ondo, M.acme_backpack].sort());
  assert.deepEqual(r.otherChains, ["ethereum"]);
  assert.equal(r.reference?.kind, "underlying");
  assert.equal(r.reference?.priceUsd, 198);
  const x = r.wrappers.find((w) => w.mint === M.acme_xstock)!;
  assert.equal(x.issuer, "Backed Finance (xStocks)");
  assert.equal(x.priceUsd, 201.98);
  assert.equal(x.gapBps, Math.round((201.98 / 198 - 1) * 10_000));
  assert.equal(x.liquidityRank, 1);
  const ids = new Set(r.pack.observations.map((o) => o.id));
  for (const w of r.wrappers) for (const id of w.observationIds) assert.ok(ids.has(id), `${id} resolves`);
  for (const o of r.pack.observations) {
    if (o.derivation) for (const i of o.derivation.inputs) assert.ok(ids.has(i), `${o.id} input ${i} resolves`);
    else assert.ok(o.source.endpoint && o.source.retrievedAt && o.source.snapshotDigest.length === 64, `${o.id} has a source`);
  }
  const md = renderEquity(r);
  assert.match(md, /Synthetic fixture run/);
  assert.match(md, /\| ACMEx /);
  assert.match(md, /Data provided by \[CoinGecko\]/);
});

test("SC-019-02: issuer controls are explained; a paused mint and a multiplier are called out", async () => {
  const { client, mints } = setup();
  const r = await equityPack(client, mints, "acme-corp");
  const x = r.wrappers.find((w) => w.mint === M.acme_xstock)!;
  assert.equal(x.controls.program, "token-2022");
  assert.ok(x.controls.permanentDelegate);
  assert.equal(x.controls.pausable?.paused, false);
  assert.equal(x.controls.transferHook?.programId, null, "inactive hook is not reported as active");
  const delegate = r.pack.observations.find((o) => o.mint === M.acme_xstock && o.metric === "permanent_delegate")!;
  assert.match(delegate.note!, /Expected for a regulated issuer/);
  assert.equal(delegate.source.endpoint, "solana-rpc getAccountInfo");

  const bp = r.wrappers.find((w) => w.mint === M.acme_backpack)!;
  assert.equal(bp.controls.pausable?.paused, true);
  assert.ok(r.warnings.some((w) => /PAUSED/.test(w)));

  const on = r.wrappers.find((w) => w.mint === M.acme_ondo)!;
  assert.equal(on.controls.scaledUi?.multiplier, 1.02);
  assert.equal(on.perShareUsd, Math.round((206.04 / 1.02) * 1e6) / 1e6);
  assert.equal(on.gapBps, Math.round((on.perShareUsd! / 198 - 1) * 10_000), "gap uses the per-share price");
  assert.ok(r.warnings.some((w) => /multiplier of 1.02/.test(w)));

  const md = renderEquity(r);
  assert.ok(md.indexOf("PAUSED") < md.indexOf("## Solana wrappers"), "paused warning sits above the table");
  assert.doesNotMatch(md.split("## Evidence")[0]!, /rug/i);
  assert.match(md, /Closest to the reference, not paused and with enough liquidity: \*\*ACMEx\*\*/, "paused wrapper is never recommended");
});

test("SC-019-03: no underlying price falls back to the labelled tokenized aggregate", async () => {
  const { client, mints } = setup();
  const r = await equityPack(client, mints, "initech");
  assert.equal(r.reference?.kind, "tokenized_aggregate");
  assert.match(r.reference!.label, /not the share price/);
  const und = r.pack.observations.find((o) => o.metric === "underlying_price")!;
  assert.equal(und.value, null);
  assert.equal(und.coverage, "missing");
  assert.ok(r.warnings.some((w) => /not the real share price/.test(w)));
  assert.equal(r.wrappers[0]!.gapBps, Math.round((50.25 / 50 - 1) * 10_000));
});

test("SC-019-04: an RWA with no Solana wrapper stops before any wrapper work", async () => {
  const { client, mints } = setup();
  const r = await equityPack(client, mints, "globex");
  assert.equal(r.wrappers.length, 0);
  assert.deepEqual(r.otherChains, ["ethereum"]);
  assert.ok(r.warnings.some((w) => /no Solana token/.test(w) && /No specialist should be charged/.test(w)));
  assert.deepEqual(client.requests, ["/rwas/globex?tokenized_market_data=true&tokens=true"]);
});

test("SC-019-04: an unknown RWA id is reported, not guessed", async () => {
  const { client, mints } = setup();
  const r = await equityPack(client, mints, "nope");
  assert.equal(r.wrappers.length, 0);
  assert.ok(r.warnings.some((w) => /HTTP 404/.test(w)));
});

test("SC-020-01: a weekend brief warns about drift since the last close", async () => {
  const { client, mints } = setup(SATURDAY);
  const r = await equityPack(client, mints, "acme-corp");
  assert.equal(r.session?.state, "closed_weekend");
  assert.equal(r.session?.lastClose, "2026-12-04T21:00:00.000Z");
  assert.equal(r.closeReference?.priceUsd, 196);
  const x = r.wrappers.find((w) => w.mint === M.acme_xstock)!;
  assert.equal(x.driftSinceCloseBps, Math.round((201.98 / 196 - 1) * 10_000));
  assert.ok(r.warnings.some((w) => /ACMEx has moved \+\d+ bps since the last close/.test(w)));
  const drift = r.pack.observations.find((o) => o.mint === M.acme_xstock && o.metric === "drift_since_close")!;
  assert.ok(drift.derivation?.inputs.includes(r.closeReference!.observationId));
  assert.match(renderEquity(r), /US market: \*\*closed \(weekend\)\*\*/);
});

test("SC-020-01: the drift threshold is respected", async () => {
  const { client, mints } = setup(SATURDAY);
  const r = await equityPack(client, mints, "acme-corp", { driftThresholdBps: 10_000 });
  assert.ok(!r.warnings.some((w) => /since the last close/.test(w)));
});

test("SC-020-02: an open-market brief shows no drift warning and skips the chart call", async () => {
  const { client, mints } = setup(MONDAY_OPEN);
  const r = await equityPack(client, mints, "acme-corp");
  assert.equal(r.session?.state, "open");
  assert.equal(r.closeReference, null);
  assert.ok(!r.warnings.some((w) => /since the last close/.test(w)));
  assert.ok(!client.requests.some((k) => k.includes("market_chart")));
});

test("SC-020-03: missing close history is reported with its coverage", async () => {
  const { client, mints } = setup(SATURDAY);
  const r = await equityPack(client, mints, "initech");
  const close = r.pack.observations.find((o) => o.metric === "price_at_last_close")!;
  assert.equal(close.value, null);
  assert.equal(close.coverage, "unavailable_plan");
  assert.equal(r.wrappers[0]!.driftSinceCloseBps, null);
});

test("SC-020-03: NYSE session rules (holidays, half days, daylight saving)", () => {
  assert.equal(nyseSession(new Date("2026-12-25T16:00:00Z")).state, "closed_holiday");
  assert.equal(nyseSession(new Date("2026-12-25T16:00:00Z")).holiday, "Christmas Day");
  assert.equal(nyseSession(new Date("2026-12-28T14:00:00Z")).lastClose, "2026-12-24T18:00:00.000Z", "Christmas Eve closes at 13:00 ET");
  assert.equal(nyseSession(new Date("2026-12-24T17:00:00Z")).state, "open");
  assert.equal(nyseSession(new Date("2026-12-24T19:00:00Z")).state, "after_hours");
  assert.equal(nyseSession(new Date("2026-07-06T13:45:00Z")).state, "open", "EDT: 09:45 ET is 13:45Z");
  assert.equal(nyseSession(new Date("2026-07-06T13:15:00Z")).state, "pre_market");
  assert.equal(nyseSession(new Date("2026-12-07T14:45:00Z")).state, "open", "EST: 09:45 ET is 14:45Z");
  assert.equal(nyseSession(new Date("2026-12-07T06:00:00Z")).state, "closed_overnight");
  assert.equal(nyseSession(new Date("2026-12-07T06:00:00Z")).lastClose, "2026-12-04T21:00:00.000Z");
});

test("mint parsing: absent account and legacy program", async () => {
  const none = issuerControls({ mint: "x", body: { result: { value: null } }, retrievedAt: "", digest: "", synthetic: true, rpc: "fixture" });
  assert.equal(none.parsed, false);
  const legacy = issuerControls({ mint: "x", body: { result: { value: { owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: { parsed: { info: { mintAuthority: null, freezeAuthority: null } } } } } }, retrievedAt: "", digest: "", synthetic: true, rpc: "fixture" });
  assert.equal(legacy.program, "token");
  assert.equal(legacy.permanentDelegate, undefined);
});

test("RPC reader posts jsonParsed getAccountInfo and never records the RPC key", async () => {
  let sent: unknown;
  const fake = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ result: { value: null } }));
  }) as unknown as typeof fetch;
  const acct = await new RpcMintReader("https://rpc.example.com/?api-key=SECRET", fake).read("Mint1");
  assert.deepEqual(sent, { jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: ["Mint1", { encoding: "jsonParsed" }] });
  assert.equal(acct.rpc, "https://rpc.example.com");
  assert.doesNotMatch(JSON.stringify(acct), /SECRET/);
  assert.equal(redactUrl("https://x.io/v2/KEY"), "https://x.io/…");
});

// ---- Live captures (fixtures/rwa-live, 5 Dec 2026, read-only) ----
const LIVE = join(import.meta.dirname, "..", "fixtures", "rwa-live");
const liveMint = (mint: string) =>
  issuerControls({ mint, body: JSON.parse(readFileSync(join(LIVE, `mint-${mint}.json`), "utf8")), retrievedAt: "2026-12-05T05:00:00Z", digest: "", synthetic: false, rpc: "capture" });

test("live: Tesla xStock mint shows Token-2022 issuer controls", () => {
  const c = liveMint("XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB");
  assert.equal(c.program, "token-2022");
  assert.equal(c.permanentDelegate, "5aMNNLQJwAEeoemTEMkv5NVjqKwvvefRYCQ5Z67HFvEq");
  assert.deepEqual(c.pausable, { authority: "JDq14BWvqCRFNu1krb12bcRpbGtJZ1FLEakMw6FdxJNs", paused: false });
  assert.equal(c.scaledUi?.multiplier, 1);
  assert.equal(c.transferHook?.programId, null);
  assert.equal(c.metadata?.symbol, "TSLAx");
  assert.ok(c.other.includes("confidentialTransferMint"));
});

test("live: Tesla Ondo mint has no permanent delegate and a past multiplier update is applied", () => {
  const c = liveMint("KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo");
  assert.equal(c.permanentDelegate, undefined);
  assert.equal(c.scaledUi?.multiplier, 1);
  assert.equal(c.scaledUi?.newMultiplier, undefined, "effective time 1792155555 (Oct 2026) has passed");
  assert.equal(c.metadata?.symbol, "TSLAon");
});

test("live: /rwas/tesla lists Solana mints under the 'solana' platform key with issuers", async () => {
  const body = JSON.parse(readFileSync(join(LIVE, "rwa-tesla-excerpt.json"), "utf8"));
  const res = { status: 200, body, retrievedAt: "2026-12-05T05:00:00Z", digest: "d", synthetic: false };
  const fake = { get: async (path: string) => (path === "/rwas/tesla" ? res : { status: 404, body: {}, retrievedAt: res.retrievedAt, digest: "d", synthetic: false }) };
  const r = await equityPack(new CoinGeckoClient(fake), new FixtureMintReader(LIVE, false, res.retrievedAt), "tesla");
  assert.deepEqual(r.wrappers.map((w) => [w.symbol, w.issuer]), [["TSLAx", "xStocks"], ["TSLAon", "Ondo Finance"]]);
  assert.equal(r.reference?.kind, "tokenized_aggregate", "without the Analyst underlying call, the labelled aggregate is used");
  assert.ok(r.otherChains.includes("ethereum"));
});

test("live replay: Tesla on Saturday 5 Dec 2026 uses the underlying price and drift since Friday's close", async () => {
  const at = "2026-12-05T05:20:38Z";
  const c = new CoinGeckoClient(new FixtureTransport(LIVE));
  const r = await equityPack(c, new FixtureMintReader(LIVE, false, at), "tesla");
  assert.equal(r.synthetic, false);
  assert.equal(r.reference?.kind, "underlying");
  assert.equal(r.reference?.priceUsd, 405.3325);
  assert.equal(r.session?.state, "closed_weekend");
  assert.ok(r.closeReference, "close price found in tokenized_prices");
  const x = r.wrappers.find((w) => w.mint === "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB")!;
  assert.equal(x.symbol, "TSLAx");
  assert.equal(x.gapBps, 110);
  assert.notEqual(x.driftSinceCloseBps, null);
  const on = r.wrappers.find((w) => w.mint === "KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo")!;
  assert.equal(on.priceUsd, null, "CoinGecko returned no price for TSLAon");
  assert.equal(on.thin, true);
});

test("thin liquidity: a tiny pool's price is warned about and never the cheapest or recommended", async () => {
  const { client, mints } = setup(MONDAY_OPEN);
  const r = await equityPack(client, mints, "acme-corp", { thinReserveUsd: 100_000 });
  const bp = r.wrappers.find((w) => w.mint === M.acme_backpack)!;
  assert.equal(bp.thin, true);
  assert.equal(bp.gapToCheapestBps, null);
  assert.ok(r.warnings.some((w) => /\$90,000 of reserve; its price is unreliable/.test(w)));
});

// ---- Web stock comparison (issue #57) ----
import { findStock } from "../src/equity/lookup.ts";
import { runStockComparison, watchMints, wrapperFindings } from "../src/equity/web.ts";
import { NO_PRICE } from "../src/equity/render.ts";
import { EventLog, type Stamped } from "../src/events.ts";

test("SC-026-01: a stock name or ticker on CoinGecko's RWA list offers the comparison", async () => {
  const { client } = setup();
  assert.deepEqual(await findStock(client, "Acme Corp"), { rwaId: "acme-corp", name: "Acme Corp", symbol: "ACME" });
  assert.equal((await findStock(client, "acme"))?.rwaId, "acme-corp", "ticker");
  assert.equal((await findStock(client, "  INITECH "))?.rwaId, "initech", "case and spaces");
  assert.equal(await findStock(client, M.acme_xstock!), null, "a mint address is a token search, not a stock");
});

test("SC-026-01: 'Tesla' offers the comparison when the RWA list is unavailable, via the RWA id", async () => {
  const body = JSON.parse(readFileSync(join(LIVE, "rwa-tesla-excerpt.json"), "utf8"));
  const ok = (b: unknown) => ({ status: 200, body: b, retrievedAt: "t", digest: "d", synthetic: false });
  const fake = { get: async (path: string) => (path === "/rwas/tesla" ? ok(body) : { status: 404, body: {}, retrievedAt: "t", digest: "d", synthetic: false }) };
  const m = await findStock(new CoinGeckoClient(fake), "Tesla");
  assert.equal(m?.rwaId, "tesla");
  assert.match(m!.name, /Tesla/);
  const list = { get: async (path: string) => (path === "/rwas/list" ? ok({ data: [{ id: "tesla", symbol: "tsla", name: "Tesla" }, { id: "nvidia", symbol: "nvda", name: "NVIDIA" }] }) : ok({})) };
  assert.equal((await findStock(new CoinGeckoClient(list), "NVDA"))?.rwaId, "nvidia", "enveloped list and ticker");
});

test("SC-026-04: an unknown stock is not matched, so the search stays a token search", async () => {
  const { client } = setup();
  assert.equal(await findStock(client, "Hooli"), null);
  assert.equal(await findStock(client, "JUP"), null);
  assert.equal(await findStock(client, "a"), null, "too short to match a stock");
});

test("SC-026-02: each wrapper has price, gap, reserve and controls, every figure cited and checked", async () => {
  const { client, mints } = setup(MONDAY_OPEN);
  const log = new EventLog();
  const run = await runStockComparison(client, mints, "acme-corp", log.emit);
  const reads = log.events.filter((e) => e.type === "mint.read");
  assert.equal(reads.length, 3, "one mint account read per wrapper");
  const cmp = log.events.find((e) => e.type === "wrappers.compared") as Extract<Stamped, { type: "wrappers.compared" }>;
  assert.equal(cmp.wrappers.length, 3);
  assert.equal(cmp.withheld, 0, cmp.reasons.join("; "));
  for (const w of cmp.wrappers) {
    assert.equal(typeof w.priceUsd, "number");
    assert.equal(typeof w.gapBps, "number");
    assert.equal(typeof w.reserveUsd, "number");
    assert.ok(w.controls.length > 0);
    assert.ok(w.evidence.length >= 3);
  }
  assert.ok(run.checked.every((c) => c.status === "ok" && c.claims.length === 3));
  assert.match(run.markdown, /Data provided by \[CoinGecko\]/, "CoinGecko attribution");
});

test("SC-026-02: a figure that does not match its evidence is withheld from the view", async () => {
  const { client, mints } = setup(MONDAY_OPEN);
  const r = await equityPack(client, mints, "acme-corp");
  const f = wrapperFindings(r)[0]!;
  f.claims[0]!.value += 50;
  const { checkFindings } = await import("../src/claims.ts");
  const [c] = checkFindings([f], [r.pack as never], r.wrappers[0]!.mint);
  assert.equal(c!.status, "withheld");
});

test("SC-026-03: a wrapper without a price reads 'no CoinGecko price' and is not the closest", async () => {
  const at = "2026-12-05T05:20:38Z";
  const log = new EventLog();
  const run = await runStockComparison(new CoinGeckoClient(new FixtureTransport(LIVE)), new FixtureMintReader(LIVE, false, at), "tesla", log.emit);
  const cmp = log.events.find((e) => e.type === "wrappers.compared") as Extract<Stamped, { type: "wrappers.compared" }>;
  const on = cmp.wrappers.find((w) => w.symbol === "TSLAon")!;
  assert.equal(on.priceUsd, null, "never zero");
  assert.notEqual(cmp.closest, "TSLAon");
  assert.match(run.markdown, new RegExp(`TSLAon.*\\| ${NO_PRICE} \\|`));
  assert.doesNotMatch(run.markdown, /\| \$0 \|/);
});

test("watchMints reports a missing mint account as not found", async () => {
  const log = new EventLog();
  await watchMints(new FixtureMintReader(DIR, true, SATURDAY), log.emit).read("Missing1111111111111111111111111111111111");
  assert.deepEqual((log.events[0] as Extract<Stamped, { type: "mint.read" }>).found, false);
});
