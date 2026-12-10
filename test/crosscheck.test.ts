/** Issue #99: the Researcher cross-checks each specialist's CoinGecko figures against free independent sources. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { briefJson } from "../src/agent.ts";
import { renderMarkdown, type Brief } from "../src/brief.ts";
import { checkFindings, type CheckedFinding, type Finding } from "../src/claims.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import type { EvidencePack, Observation } from "../src/evidence/types.ts";
import type { RunEvent } from "../src/events.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { marketPack } from "../src/packs.ts";
import { fixtureSpecialists, runBrief, type ComposerInput, type Specialists } from "../src/run.ts";
import { DEVNET_FLOOR } from "../src/tariff.ts";
import { confidenceOf, crossCheck, grade, type CrossCheck } from "../src/verify/crosscheck.ts";
import { FixtureSources, HttpSources, type IndependentSources, type SourceResponse } from "../src/verify/sources.ts";
import { crossCheckView } from "../src/view.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const XC = join(import.meta.dirname, "..", "fixtures", "crosscheck");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;
const LISTED = MINTS.acme_protocol_listed!;
const MINT_ONLY = MINTS.acme_meme_mint_only!;
const client = () => new CoinGeckoClient(new FixtureTransport(DIR));

async function confirmed(c: CoinGeckoClient, mint: string) {
  const r = await resolve(c, mint);
  if (r.kind !== "candidates") throw new Error("expected candidates");
  return confirm(c, r.candidates[0]!, "mint");
}

/** The recorded sources, with one response rewritten. */
function patched(key: "jupiterPrice" | "jupiterToken" | "dexPairs" | "tokenSupply" | "largestAccounts", edit: (r: SourceResponse) => SourceResponse): IndependentSources {
  const base = new FixtureSources(XC);
  const s: IndependentSources = {
    jupiterPrice: (m) => base.jupiterPrice(m),
    jupiterToken: (m) => base.jupiterToken(m),
    dexPairs: (m) => base.dexPairs(m),
    tokenSupply: (m) => base.tokenSupply(m),
    largestAccounts: (m) => base.largestAccounts(m),
    pythFeeds: (x) => base.pythFeeds(x),
    pythLatest: (x) => base.pythLatest(x),
  };
  const orig = s[key];
  s[key] = async (m: string) => edit(await orig(m));
  return s;
}

const down: IndependentSources = {
  jupiterPrice: async (m) => fail("jupiter", "/price/v3", { ids: m }),
  jupiterToken: async (m) => fail("jupiter-tokens", "/tokens/v2/search", { query: m }),
  dexPairs: async (m) => fail("dexscreener", `/token-pairs/v1/solana/${m}`, {}),
  tokenSupply: async (m) => fail("solana-rpc", "getTokenSupply", { account: m }),
  largestAccounts: async (m) => fail("solana-rpc", "getTokenLargestAccounts", { account: m }),
  pythFeeds: async (x) => fail("pyth", "/v2/price_feeds", { query: x }),
  pythLatest: async (x) => fail("pyth", "/v2/updates/price/latest", { "ids[]": x }),
};

function fail(source: SourceResponse["source"], endpoint: string, query: Record<string, string>): SourceResponse {
  return { source, endpoint, query, status: 0, body: null, retrievedAt: "2026-12-10T00:00:00Z", digest: "0".repeat(64), synthetic: false, error: "no answer within 6000 ms" };
}

const run = async (mint: string, sources?: IndependentSources, specialists?: Specialists, events?: RunEvent[]) =>
  runBrief(client(), await confirmed(client(), mint), {
    rates: DEVNET_FLOOR, budgetMicro: 1_000_000, ...(sources ? { sources } : {}), ...(specialists ? { specialists } : {}),
    ...(events ? { events: (e: RunEvent) => void events.push(e) } : {}),
  });

const src = () => ({ endpoint: "test", query: {}, pointer: "", retrievedAt: "2026-12-10T00:00:00Z", snapshotDigest: "0".repeat(64), synthetic: true });
const checksOf = (b: Brief, role: string) => b.sections.find((s) => s.role === role)!.crossCheck!;
const obsOf = (b: Brief) => new Map(b.packs.flatMap((p) => p.observations).map((o) => [o.id, o] as const));

test("SC-042-01: figures that agree are aligned, with the drift and the independent value cited", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  const price = checksOf(b, "market").find((k) => k.metric === "price" && k.source === "Jupiter Price API v3")!;
  assert.equal(price.status, "aligned");
  assert.equal(price.observationId, "M2");
  assert.equal(price.drift, 0.19);
  const obs = obsOf(b);
  // The independent value and the drift are observations a finding can cite, with their own source.
  const ind = obs.get(price.independentId!)!;
  assert.equal(ind.value, 0.4221);
  assert.equal(ind.source.endpoint, "jupiter:/price/v3");
  assert.equal(ind.unit, "USD");
  const drift = obs.get(price.driftId!)!;
  assert.equal(drift.value, 0.19);
  assert.deepEqual(drift.derivation!.inputs, [price.independentId, "M2"]);
  // The other independent methods each ran.
  const sources = new Set(b.sections.flatMap((s) => s.crossCheck ?? []).map((k) => k.source));
  for (const s of ["Jupiter Price API v3", "Pyth Hermes", "Solana RPC", "DexScreener", "Jupiter Price API v3 × Solana RPC"]) assert.ok(sources.has(s), s);
  const md = renderMarkdown(b);
  assert.match(md, /## Cross-check against independent sources/);
  assert.match(md, /price \[M2\] vs Jupiter Price API v3: \*\*aligned\*\*, drift \+0\.19%/);
  assert.match(md, /Independent cross-checks: .*DexScreener/);
});

test("SC-042-02: a 20% price disagreement is a conflict and lowers, but never withholds, the findings citing it", async () => {
  const jup = patched("jupiterPrice", (r) => ({ ...r, body: { [LISTED]: { usdPrice: 0.4213 * 1.2, priceChange24h: -3.0 } } }));
  const events: RunEvent[] = [];
  const b = await run(LISTED, jup, undefined, events);
  const price = checksOf(b, "market").find((k) => k.metric === "price" && k.source === "Jupiter Price API v3")!;
  assert.equal(price.status, "conflict");
  assert.equal(price.drift, 20);
  const market = b.sections.find((s) => s.role === "market")!;
  const citing = market.findings.filter((f) => f.claims.some((c) => c.observationId === "M2"));
  assert.ok(citing.length > 0);
  for (const f of citing) {
    assert.equal(f.status, "ok", "the claim checker's verdict is unchanged");
    assert.equal(f.confidence?.level, "low");
    assert.ok(f.confidence!.reasons.some((r) => r.includes("[M2]") && r.includes("+20%")));
  }
  // The FDV built on Jupiter's price conflicts too; findings that cite neither stay high.
  assert.equal(checksOf(b, "market").find((k) => k.metric === "fully_diluted_valuation")!.status, "conflict");
  const supply = market.findings.find((f) => f.text.startsWith("Circulating share"))!;
  assert.notEqual(supply.confidence?.level, "low");
  assert.match(renderMarkdown(b), /\(low confidence: price \[M2\]: Jupiter Price API v3 differs by \+20%/);
  const ev = events.find((e) => e.type === "crosscheck.done" && e.role === "market") as Extract<RunEvent, { type: "crosscheck.done" }>;
  assert.ok(ev.conflict >= 2);
  const view = crossCheckView(b)!;
  assert.ok(view.flagged.some((f) => f.level === "low" && f.role === "market"));
  assert.equal(view.rows.find((r) => r.metric === "Price" && r.source === "Jupiter Price API v3")!.drift, "+20%");
});

test("SC-042-02: a derived figure inherits its inputs' conflict (returned-pools total over a drained pool)", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  const liq = b.sections.find((s) => s.role === "liquidity")!;
  assert.equal(liq.crossCheck!.find((k) => k.observationId === "L5")!.status, "conflict");
  const total = liq.findings.find((f) => f.claims.some((c) => c.observationId === "L6"))!;
  assert.equal(total.status, "ok");
  assert.equal(total.confidence!.level, "low");
  assert.match(total.confidence!.reasons[0]!, /\[L5\]/);
  const sample = liq.findings.find((f) => f.claims.some((c) => c.observationId === "L1"))!;
  assert.equal(sample.confidence!.level, "high");
});

test("SC-042-03: sources that fail leave figures unverified, guess nothing and the brief completes", async () => {
  const b = await run(LISTED, down);
  // Issue #113: CoinGecko's checks of our own figures need no independent source, so they still run.
  const all = b.sections.flatMap((s) => s.crossCheck ?? []).filter((k) => k.subject !== "ours");
  assert.ok(all.length > 0);
  assert.ok(all.every((k) => k.status === "unverified"), JSON.stringify(all.filter((k) => k.status !== "unverified")));
  assert.ok(all.every((k) => k.independent === null && k.independentId === undefined));
  assert.ok(all.some((k) => /no answer within 6000 ms/.test(k.note)));
  // No independent observation was invented, and the brief has every section and finding.
  // 13 before #113; 35 with the #113 observations; plus 2 drift observations from the CoinGecko checks of our figures.
  assert.equal(b.packs[0]!.observations.length, 37);
  assert.ok(b.sections.every((s) => s.findings.some((f) => f.status === "ok")));
  // Only findings that cite a figure CoinGecko checked for us (#113) can carry a confidence here.
  const ours = new Set(b.sections.flatMap((s) => s.crossCheck ?? []).filter((k) => k.subject === "ours").map((k) => k.observationId));
  for (const f of b.sections.flatMap((s) => s.findings))
    assert.ok(!f.confidence || f.confidence.level === "unchecked" || f.claims.some((c) => ours.has(c.observationId)), JSON.stringify(f));
});

test("SC-042-03: a live source that times out or answers an RPC error is reported, never thrown", async () => {
  const slow: typeof fetch = (_u, init) => new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("t"), { name: "TimeoutError" }))));
  const s = new HttpSources({ rpcUrl: "https://rpc.example.com/?api-key=SECRET", fetchImpl: slow, timeoutMs: 20 });
  const r = await s.jupiterPrice(LISTED);
  assert.equal(r.status, 0);
  assert.equal(r.error, "no answer within 20 ms");
  // The holder scan gets its own, longer limit.
  const s1 = new HttpSources({ rpcUrl: "https://rpc.example.com/?api-key=SECRET", fetchImpl: slow, timeoutMs: 20, largestAccountsTimeoutMs: 60 });
  assert.equal((await s1.largestAccounts(LISTED)).error, "no answer within 60 ms");
  assert.equal((await s1.tokenSupply(LISTED)).error, "no answer within 20 ms");
  const rpcErr: typeof fetch = async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32005, message: "busy" } }), { status: 200 });
  const s2 = new HttpSources({ rpcUrl: "https://rpc.example.com/?api-key=SECRET", fetchImpl: rpcErr });
  const sup = await s2.tokenSupply(LISTED);
  assert.equal(sup.status, 502);
  // The RPC key never reaches the recorded query.
  assert.ok(!JSON.stringify(sup).includes("SECRET"));
  assert.equal(sup.query.rpc, "https://rpc.example.com");
  // Each distinct request is made once per run.
  let calls = 0;
  const counting: typeof fetch = async () => (calls++, new Response("[]", { status: 200 }));
  const s3 = new HttpSources({ rpcUrl: "https://rpc.example.com", fetchImpl: counting });
  await Promise.all([s3.dexPairs(LISTED), s3.dexPairs(LISTED)]);
  assert.equal(calls, 1);
});

test("SC-042-04: without sources the brief, its evidence IDs and its checks are exactly as before", async () => {
  const before = await run(LISTED);
  assert.ok(before.sections.every((s) => s.crossCheck === undefined));
  assert.ok(before.sections.flatMap((s) => s.findings).every((f) => f.confidence === undefined));
  assert.doesNotMatch(renderMarkdown(before), /Cross-check/);
  const after = await run(LISTED, new FixtureSources(XC));
  // Every CoinGecko observation keeps its ID and value; the new ones come after them.
  for (const [i, p] of before.packs.entries()) {
    const q = after.packs[i]!;
    assert.deepEqual(q.observations.slice(0, p.observations.length), p.observations);
    assert.ok(q.observations.slice(p.observations.length).every((o) => o.metric.includes("_")));
  }
  // The same findings pass and are withheld, with the same reasons. The sources' Solana RPC also feeds the
  // control-key trace (#111), whose own findings are added; they cite only the trace's appended observations.
  // The post-quantum section (#142) says "not determined" without the trace and holds the trace's findings with it.
  const verdicts = (b: Brief) => b.sections.filter((s) => s.role !== "post-quantum").flatMap((s) => s.findings.map((f) => [f.text, f.status, f.reasons]));
  const keyIds = new Set(after.packs[2]!.observations.slice(before.packs[2]!.observations.length).filter((o) => /^(control_|pq_|team_pq)/.test(o.metric)).map((o) => o.id));
  const fromTrace = (t: string) => [...t.matchAll(/\[(S\d+)\]/g)].some((m) => keyIds.has(m[1]!));
  assert.deepEqual(verdicts(after).filter(([t]) => !fromTrace(t as string)), verdicts(before));
});

test("SC-042-05: figures with no free method are listed as unverified with the reason", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  const all = b.sections.flatMap((s) => s.crossCheck ?? []);
  for (const m of ["max_supply", "gt_score"]) {
    const k = all.find((x) => x.metric === m)!;
    assert.equal(k.status, "unverified", m);
    assert.equal(k.source, "none");
    assert.ok(k.note.length > 20);
  }
  assert.match(all.find((x) => x.metric === "max_supply")!.note, /project statement/);
});

test("Jupiter Tokens checks circulating supply and holder count, matched on the exact mint", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  const all = b.sections.flatMap((s) => s.crossCheck ?? []);
  const circ = all.find((x) => x.metric === "circulating_supply")!;
  assert.equal(circ.source, "Jupiter Tokens API v2");
  assert.equal(circ.independent, 101200000, "the look-alike listed first is ignored");
  assert.equal(circ.status, "aligned");
  const holders = all.find((x) => x.metric === "holder_count")!;
  assert.equal(holders.independent, 21650);
  assert.equal(holders.status, "drift", "17.5% apart: outside 10%, inside 50%");
  // Unrecorded mint: unverified with the source named, never a guess.
  const m = await run(MINT_ONLY, new FixtureSources(XC));
  for (const k of m.sections.flatMap((s) => s.crossCheck ?? []).filter((x) => x.metric === "holder_count" || x.metric === "circulating_supply")) {
    assert.equal(k.status, "unverified");
    assert.equal(k.source, "Jupiter Tokens API v2");
  }
});

test("independent figures can be cited by a specialist and pass the unchanged claim checker", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  const k = checksOf(b, "market").find((x) => x.metric === "price" && x.source === "Jupiter Price API v3")!;
  const f: Finding = { text: `Jupiter prices it at $0.4221 [${k.independentId}], 0.19% above CoinGecko [${k.driftId}].`, claims: [
    { observationId: k.independentId!, value: 0.4221, unit: "USD" }, { observationId: k.driftId!, value: 0.19, unit: "percent" }] };
  const [c] = checkFindings([f], b.packs, LISTED);
  assert.equal(c!.status, "ok", c!.reasons.join("; "));
  assert.equal(confidenceOf(c!, checksOf(b, "market"))!.level, "high");
});

test("the composer sees each passed finding's confidence", async () => {
  let seen: ComposerInput | undefined;
  const specialists: Specialists = { ...fixtureSpecialists, composer: async (i) => ((seen = i), { summary: "Nothing to add.", openQuestions: [] }) };
  await run(LISTED, new FixtureSources(XC), specialists);
  const liq = seen!.sections.find((s) => s.role === "liquidity")!;
  assert.ok(liq.findings.some((f) => f.confidence === "low"));
  assert.ok(liq.findings.some((f) => f.confidence === "high"));
});

test("mint-only token: Jupiter checks the deepest pool's price; quote-side pools are read the right way up", async () => {
  const b = await run(MINT_ONLY, new FixtureSources(XC));
  const m = checksOf(b, "market");
  assert.equal(m.find((k) => k.source === "Jupiter Price API v3")!.metric, "pool_price");
  assert.ok(!m.some((k) => k.source === "Pyth Hermes"), "no symbol-matched oracle for an unlisted token");
  // The USDC / ACME pool has ACME on the quote side: its price is priceUsd ÷ priceNative.
  const c = await crossCheck({ role: "market", mint: MINT_ONLY, observations: [{
    id: "M1", chain: "solana", mint: MINT_ONLY, metric: "pool_price", unit: "USD", value: 0.000914, coverage: "present",
    poolAddress: "9aq8vFsDDtjF6Y27gPnsCyUZMAct8epTF8xAuevDuX6Q", source: b.packs[0]!.observations[0]!.source,
  }] }, await confirmed(client(), MINT_ONLY), new FixtureSources(XC));
  const q = c.checks.find((k) => k.source === "DexScreener")!;
  assert.equal(q.status, "aligned");
  assert.ok(Math.abs((q.independent as number) - 1 / 1093.5) < 1e-12);
  // Largest accounts were rate-limited for this mint: holder shares stay as CoinGecko reported, unchecked.
  assert.ok(!checksOf(b, "safety").some((k) => k.metric === "top10_holder_share" && k.status !== "unverified"));
});

test("authorities: CoinGecko's report is checked against the mint account; a disagreement is a conflict", async () => {
  const asset = await confirmed(client(), LISTED);
  const pack = (cg: string, chain: string | null): EvidencePack => ({ role: "safety", mint: LISTED, observations: [
    { id: "S1", chain: "solana", mint: LISTED, metric: "mint_authority", unit: "authority", value: cg, coverage: "present", source: src() },
    { id: "S2", chain: "solana", mint: LISTED, metric: "onchain_mint_authority", unit: "authority", value: chain, coverage: chain === null ? "missing" : "present", source: src() },
  ] });
  const k = async (cg: string, chain: string | null) => (await crossCheck(pack(cg, chain), asset, new FixtureSources(XC))).checks[0]!;
  assert.equal((await k("none", "none")).status, "aligned");
  assert.equal((await k("live", "Auth1111111111111111111111111111111111111111")).status, "aligned");
  const bad = await k("none", "Auth1111111111111111111111111111111111111111");
  assert.equal(bad.status, "conflict");
  assert.match(bad.note, /mint account says/);
  assert.equal((await k("none", null)).status, "unverified");
});

test("Pyth is used only for one exact USD feed of the symbol", async () => {
  const asset = { ...(await confirmed(client(), LISTED)), symbol: "ACMEX" };
  const p = await marketPack(client(), asset);
  const feeds = (body: unknown): IndependentSources => ({ jupiterPrice: async (m) => fail("jupiter", "", { m }), jupiterToken: async (m) => fail("jupiter-tokens", "", { m }), dexPairs: async (m) => fail("dexscreener", "", { m }), tokenSupply: async (m) => fail("solana-rpc", "", { m }), largestAccounts: async (m) => fail("solana-rpc", "", { m }), pythLatest: async () => ({ ...fail("pyth", "", {}), status: 200, body: { parsed: [{ price: { price: "1", expo: 0 } }] }, error: undefined }) as SourceResponse, pythFeeds: async () => ({ ...fail("pyth", "", {}), status: 200, body, error: undefined }) as SourceResponse });
  const feed = (id: string, symbol: string) => ({ id, attributes: { symbol, quote_currency: "USD" } });
  const two = [feed("a", "Crypto.ACMEX/USD"), feed("b", "Crypto.ACMEX/USD")];
  assert.ok(!(await crossCheck(p, asset, feeds(two))).checks.some((k) => k.source === "Pyth Hermes"), "ambiguous: skipped");
  // Look-alikes Hermes returns for the query (live, 10 Dec: JUPUSD, KBONK priced per 1,000) never match.
  const decoys = [feed("c", "Crypto.ACMEXUSD/USD"), feed("d", "Crypto.KACMEX/USD")];
  assert.ok(!(await crossCheck(p, asset, feeds(decoys))).checks.some((k) => k.source === "Pyth Hermes"), "decoys: skipped");
  const one = [feed("a", "crypto.acmex/usd"), ...decoys];
  const r = await crossCheck(p, asset, feeds(one));
  assert.equal(r.checks.find((k) => k.source === "Pyth Hermes")!.status, "conflict");
});

test("tolerances: grade, and volume is a lower bound", async () => {
  assert.equal(grade(0.9, { aligned: 1, conflict: 5 }), "aligned");
  assert.equal(grade(-3, { aligned: 1, conflict: 5 }), "drift");
  assert.equal(grade(5.01, { aligned: 1, conflict: 5 }), "conflict");
  // On-chain volume far below CoinGecko's is expected (off-chain venues); far above is not.
  const vol = async (sum: number) => {
    const s = patched("dexPairs", (r) => ({ ...r, body: [{ pairAddress: "x", baseToken: { address: LISTED }, volume: { h24: sum } }] }));
    return (await run(LISTED, s)).sections[0]!.crossCheck!.find((k) => k.metric === "volume_24h")!;
  };
  assert.equal((await vol(1_000_000)).status, "aligned");
  const small = await vol(50_000);
  assert.equal(small.status, "aligned", "a small on-chain share is normal for an exchange-traded coin");
  assert.match(small.note, /under 5%/);
  assert.equal((await vol(4_000_000)).status, "conflict");
});

test("the machine-readable brief carries the cross-check and each finding's confidence, with the evidence behind them", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  const j = briefJson(b);
  assert.ok(j.crossCheck && j.crossCheck.length > 10);
  const k = j.crossCheck.find((x) => x.observationId === "L5")!;
  assert.equal(k.status, "conflict");
  assert.ok(j.evidence.some((e) => e.id === k.independentId) && j.evidence.some((e) => e.id === k.driftId));
  assert.ok(j.findings.some((f) => f.confidence?.level === "low"));
  // A run without the cross-check keeps its old shape.
  assert.equal(briefJson(await run(LISTED)).crossCheck, undefined);
});

test("cross-check observations never carry a secret and stay on the confirmed mint", async () => {
  const b = await run(LISTED, new FixtureSources(XC));
  for (const o of b.packs.flatMap((p) => p.observations) as Observation[]) {
    assert.equal(o.mint, LISTED);
    assert.ok(!/api-key|SECRET/i.test(JSON.stringify(o.source)));
  }
  const unchecked: CheckedFinding = { text: "x", claims: [], status: "withheld", reasons: ["r"] };
  assert.equal(confidenceOf(unchecked, [] as CrossCheck[]), undefined, "withheld findings get no confidence");
});

test("Pyth refusing latest prices without a key is shown as unverified, not skipped silently", async () => {
  const base = new FixtureSources(XC);
  const s: IndependentSources = { jupiterPrice: (m) => base.jupiterPrice(m), jupiterToken: (m) => base.jupiterToken(m), dexPairs: (m) => base.dexPairs(m), tokenSupply: (m) => base.tokenSupply(m),
    largestAccounts: (m) => base.largestAccounts(m), pythFeeds: (x) => base.pythFeeds(x), pythLatest: async (x) => ({ ...fail("pyth", "/v2/updates/price/latest", { "ids[]": x }), status: 401, error: "HTTP 401" }) };
  const b = await run(LISTED, s);
  const k = checksOf(b, "market").find((x) => x.source === "Pyth Hermes")!;
  assert.equal(k.status, "unverified");
  assert.match(k.note, /requires a key/);
  // Jupiter still checks the same price.
  assert.equal(checksOf(b, "market").find((x) => x.metric === "price" && x.source === "Jupiter Price API v3")!.status, "aligned");
});

test("Jupiter Tokens sends the optional key as x-api-key and keeps it out of the record", async () => {
  let auth: string | null = null;
  let url = "";
  const fetchImpl = (async (u: URL | string, init?: RequestInit) => {
    url = String(u);
    auth = new Headers(init?.headers).get("x-api-key");
    return new Response("[]", { status: 200 });
  }) as typeof fetch;
  const r = await new HttpSources({ rpcUrl: "https://rpc.invalid", fetchImpl, jupiterApiKey: "SECRET-JUP" }).jupiterToken("Mint1");
  assert.equal(url, "https://api.jup.ag/tokens/v2/search?query=Mint1");
  assert.equal(auth, "SECRET-JUP");
  assert.ok(!JSON.stringify(r).includes("SECRET-JUP"));
});

test("Pyth key goes in a Bearer header to the keyed Hermes path and never into the recorded query", async () => {
  const seen: Array<{ url: string; auth: string | null }> = [];
  const fetchImpl = (async (u: URL | string, init?: RequestInit) => {
    seen.push({ url: String(u), auth: new Headers(init?.headers).get("authorization") });
    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;
  const keyed = new HttpSources({ rpcUrl: "https://rpc.invalid", fetchImpl, pythApiKey: "SECRET-PYTH" });
  const r = await keyed.pythLatest("abc");
  assert.equal(seen[0]!.url.startsWith("https://pyth.dourolabs.app/hermes/v2/updates/price/latest?"), true);
  assert.equal(seen[0]!.auth, "Bearer SECRET-PYTH");
  assert.ok(!JSON.stringify(r).includes("SECRET-PYTH"));
  // Without a key or URL Pyth is not called at all (no paid plan; Hermes refuses keyless prices).
  const open = new HttpSources({ rpcUrl: "https://rpc.invalid", fetchImpl });
  const off = await open.pythFeeds("JUP");
  assert.equal(seen.length, 1);
  assert.equal(off.error, "not configured");
  const viaUrl = new HttpSources({ rpcUrl: "https://rpc.invalid", fetchImpl, pythUrl: "https://hermes.example/" });
  await viaUrl.pythFeeds("JUP");
  assert.equal(seen[1]!.url.startsWith("https://hermes.example/v2/price_feeds?"), true);
  assert.equal(seen[1]!.auth, null);
});

test("A Pyth key without entitlement (403) is named as such, not as a missing key", async () => {
  const base = new FixtureSources(XC);
  const s: IndependentSources = { jupiterPrice: (m) => base.jupiterPrice(m), jupiterToken: (m) => base.jupiterToken(m), dexPairs: (m) => base.dexPairs(m), tokenSupply: (m) => base.tokenSupply(m),
    largestAccounts: (m) => base.largestAccounts(m), pythFeeds: (x) => base.pythFeeds(x), pythLatest: async (x) => ({ ...fail("pyth", "/v2/updates/price/latest", { "ids[]": x }), status: 403, error: "HTTP 403" }) };
  const b = await run(LISTED, s);
  const k = checksOf(b, "market").find((x) => x.source === "Pyth Hermes")!;
  assert.equal(k.status, "unverified");
  assert.match(k.note, /not entitled/);
});

test("SC-047-01/02 market cap uses the median pair, and an implausible figure is unverified, not a conflict", async () => {
  const asset = await confirmed(client(), LISTED);
  const p = await marketPack(client(), asset);
  const cg = p.observations.find((o) => o.metric === "market_cap")!.value as number;
  const pair = (mc: number) => ({ baseToken: { address: LISTED }, quoteToken: { address: "So11111111111111111111111111111111111111112" }, pairAddress: `P${mc}`, marketCap: mc, liquidity: { usd: mc > 1e12 ? 9e9 : 1e5 } });
  const withPairs = (pairs: unknown[]) => patched("dexPairs", (r) => ({ ...r, status: 200, body: pairs, error: undefined }));
  const mc = async (pairs: unknown[]) => (await crossCheck(p, asset, withPairs(pairs))).checks.find((k) => k.metric === "market_cap")!;
  // one bad pair, even the deepest, does not make a conflict
  const one = await mc([pair(cg * 0.999), pair(cg * 1.001), pair(3.28e12)]);
  assert.equal(one.status, "aligned");
  assert.ok(Math.abs((one.independent as number) - cg) / cg < 0.01, "the median pair, not the $3.28T one");
  const wild = await mc([pair(cg * 500), pair(cg * 600)]);
  assert.equal(wild.status, "unverified");
  assert.match(wild.note, /implausible/);
});
