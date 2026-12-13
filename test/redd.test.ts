import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkFindings, checkSummary, citedIds, sanitizeUpstreamText } from "../src/claims.ts";
import { parseSummary } from "../src/specialists/rap.ts";
import { fixtureSpecialists, runBrief } from "../src/run.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport, HttpTransport } from "../src/evidence/transport.ts";
import { confirm, rankCandidates, resolve } from "../src/mapping.ts";
import { marketPack, safetyPack } from "../src/packs.ts";
import { renderMarkdown } from "../src/brief.ts";
import { chargeMicro, DEVNET_FLOOR, mainnetRates } from "../src/tariff.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;
const LISTED = MINTS.acme_protocol_listed!;
const MINT_ONLY = MINTS.acme_meme_mint_only!;
const client = () => new CoinGeckoClient(new FixtureTransport(DIR));

async function confirmed(c: CoinGeckoClient, mint: string) {
  const r = await resolve(c, mint);
  assert.equal(r.kind, "candidates");
  if (r.kind !== "candidates") throw new Error();
  return confirm(c, r.candidates[0]!, "mint");
}

test("SC-028-05: typing a quote asset's exact symbol (USDC) offers the real mint, not only look-alikes", async () => {
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const SOL = "So11111111111111111111111111111111111111112";
  const SYRUP = "AvZZF1YaZDziPY2RCK4oJrRVrbN3mTD9NL24hPeaZeUj";
  const tok = (a: string, symbol: string) => ({ id: `solana_${a}`, type: "token", attributes: { address: a, name: symbol, symbol } });
  const pool = (n: number, base: string, quote: string) => ({
    id: `solana_P${n}`, type: "pool",
    attributes: { address: `P${n}`, name: "x", reserve_in_usd: "1000", volume_usd: { h24: "10" } },
    relationships: { base_token: { data: { id: `solana_${base}` } }, quote_token: { data: { id: `solana_${quote}` } }, dex: { data: { id: "orca" } } },
  });
  const body = { data: [pool(1, SOL, USDC), pool(2, SYRUP, USDC)], included: [tok(SOL, "SOL"), tok(USDC, "USDC"), tok(SYRUP, "syrupUSDC")] };
  const transport = { get: async () => ({ status: 200, body, retrievedAt: "t", digest: "d", synthetic: true }) };
  const c = new CoinGeckoClient(transport);
  const r = await resolve(c, "usdc");
  assert.equal(r.kind, "candidates");
  if (r.kind !== "candidates") return;
  assert.equal(r.candidates[0]!.mint, USDC);
  assert.ok(r.candidates.some((x) => x.mint === SYRUP));
  // SOL is still a quote asset that does not match, so it stays out.
  assert.ok(!r.candidates.some((x) => x.mint === SOL));
  // A search for another token never offers USDC just because it is the quote side.
  const r2 = await resolve(c, "syrup");
  assert.ok(r2.kind === "candidates" && !r2.candidates.some((x) => x.mint === USDC));
});

test("SC-004-01: an ambiguous name lists both mints and nothing is fetched beyond search", async () => {
  const c = client();
  const r = await resolve(c, "ACME");
  assert.equal(r.kind, "candidates");
  if (r.kind !== "candidates") return;
  assert.deepEqual(r.candidates.map((x) => x.mint).sort(), [LISTED, MINT_ONLY].sort());
  assert.equal(c.requests.length, 1, "no pack or provider work before confirmation");
});

test("SC-004-01: all evidence refers to the confirmed mint", async () => {
  const c = client();
  const r = await resolve(c, "ACME");
  if (r.kind !== "candidates") throw new Error();
  const pick = r.candidates.find((x) => x.mint === MINT_ONLY)!;
  const asset = await confirm(c, pick, "selection");
  const brief = await runBrief(c, asset, { rates: DEVNET_FLOOR, budgetMicro: 1_000_000 });
  for (const p of brief.packs) for (const o of p.observations) assert.equal(o.mint, MINT_ONLY);
  assert.ok(brief.packs.flatMap((p) => p.observations).every((o) => o.source.retrievedAt));
});

test("SC-004-02: a name with no match asks for a mint and hires nobody", async () => {
  const r = await resolve(client(), "nothingburger");
  assert.equal(r.kind, "needs_mint");
});

test("SC-004-02: a typed mint returns to confirmation", async () => {
  const asset = await confirmed(client(), LISTED);
  assert.equal(asset.mint, LISTED);
  assert.equal(asset.pools.length, 2, "duplicate pool rows are de-duplicated");
});

test("an unknown mint is not confirmable", async () => {
  const r = await resolve(client(), "11111111111111111111111111111111");
  assert.equal(r.kind, "needs_mint");
});

test("SC-004-03: a missing holder statistic is labelled unavailable, never inferred", async () => {
  const c = client();
  const p = await safetyPack(c, await confirmed(c, MINT_ONLY));
  const holders = p.observations.find((o) => o.metric === "holder_count")!;
  assert.equal(holders.coverage, "missing");
  assert.equal(holders.value, null);
  const mintAuth = p.observations.find((o) => o.metric === "mint_authority")!;
  assert.equal(mintAuth.coverage, "present");
});

test('live-API authority strings: "no" reads as none, "yes" as live', async () => {
  const c = client();
  const listed = await safetyPack(c, await confirmed(c, LISTED));
  const o = listed.observations.find((x) => x.metric === "mint_authority")!;
  assert.equal(o.coverage, "present");
  assert.equal(o.value, "none");
  const meme = await safetyPack(c, await confirmed(c, MINT_ONLY));
  assert.equal(meme.observations.find((x) => x.metric === "mint_authority")!.value, "live");
  assert.equal(meme.observations.find((x) => x.metric === "freeze_authority")!.value, "none");
});

test("unlisted mint keeps on-chain evidence and labels the listing gap", async () => {
  const c = client();
  const p = await marketPack(c, await confirmed(c, MINT_ONLY));
  assert.equal(p.observations[0]!.coverage, "not_listed");
  assert.equal(p.observations.find((o) => o.metric === "pool_price")!.value, 0.000913);
});

test("quote-side pool reads the quote price, not the base price", async () => {
  const c = client();
  const asset = await confirmed(c, MINT_ONLY);
  const quoteFirst = { ...asset, pools: [...asset.pools].sort((a) => (a.side === "quote" ? -1 : 1)) };
  const p = await marketPack(c, quoteFirst);
  const price = p.observations.find((o) => o.metric === "pool_price")!;
  assert.equal(price.value, 0.000921);
  assert.match(price.source.pointer, /\/token_price_usd$/, "uses the price of the asset itself");
});

test("an idle deeper pool ranks below an active pool", async () => {
  const c = client();
  const asset = await confirmed(c, MINT_ONLY);
  assert.equal(asset.pools[0]!.dex, "meteora");
  assert.equal(asset.pools[1]!.volume24hUsd, 0);
});

test("ranking: exact symbol and listed coin beat a deeper-named copycat", () => {
  const pool = (reserveUsd: number) => ({ address: "x", name: "", dex: "d", reserveUsd, volume24hUsd: 1, side: "base" as const });
  const ranked = rankCandidates("JUP", [
    { mint: "a", name: "Jupiter USD", symbol: "JupUSD", pools: [pool(9e7), pool(1)], coinId: "jupusd" },
    { mint: "b", name: "Jupiter", symbol: "JUP", pools: [pool(5e6)], coinId: "jupiter" },
  ]);
  assert.equal(ranked[0]!.mint, "b");
  const bonk = rankCandidates("BONK", [
    { mint: "copy", name: "Bonk", symbol: "Bonk", pools: [pool(6e5)] },
    { mint: "real", name: "Bonk", symbol: "Bonk", pools: [pool(1e6), pool(1e6)], coinId: "bonk" },
  ]);
  assert.equal(bonk[0]!.mint, "real");
});

test("claim checker accepts a figure rounded to the decimals written", async () => {
  const c = client();
  const asset = await confirmed(c, LISTED);
  const packs = [await marketPack(c, asset)];
  const chg = packs[0]!.observations.find((o) => o.metric === "price_change_24h")!;
  assert.equal(chg.value, -3.42128);
  const [ok, bad] = checkFindings([
    { text: `24h change -3.42% [${chg.id}].`, claims: [{ observationId: chg.id, value: -3.42128, unit: "percent" }] },
    { text: `24h change -3.5% [${chg.id}].`, claims: [{ observationId: chg.id, value: -3.42128, unit: "percent" }] },
  ], packs, asset.mint);
  assert.equal(ok!.status, "ok");
  assert.equal(bad!.status, "withheld");
});

test("claim checker ignores citation groups and time windows but not stray figures", async () => {
  const c = client();
  const asset = await confirmed(c, LISTED);
  const packs = [await marketPack(c, asset)];
  const price = packs[0]!.observations.find((o) => o.metric === "price")!;
  const claim = [{ observationId: price.id, value: 0.4213, unit: "USD" }];
  const res = checkFindings(
    [
      { text: `Over the 24-hour window the price was $0.4213 [${price.id}, M24].`, claims: claim },
      { text: `In the last 24 hours, and over 7 days, price was $0.4213 [${price.id}].`, claims: claim },
      { text: `Price $0.4213 [${price.id}] across 24 pools.`, claims: claim },
    ],
    packs,
    asset.mint,
  );
  assert.deepEqual(res.map((r) => r.status), ["ok", "ok", "withheld"]);
  assert.match(res[2]!.reasons.join(), /24/);
});

test("planner adds a deep Safety pass when a mint authority is live, and says why", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, MINT_ONLY), { rates: DEVNET_FLOOR, budgetMicro: 1_000_000 });
  assert.ok(brief.plan.steps.some((s) => s.role === "safety_deep"));
  assert.match(brief.plan.decisions.join(" "), /mint authority is live/);
  const deep = brief.packs[2]!.observations.find((o) => o.metric === "largest_holder_share")!;
  assert.equal(deep.coverage, "unavailable_plan");
});

test("planner skips the deep pass when the Budget cannot cover it", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, MINT_ONLY), { rates: DEVNET_FLOOR, budgetMicro: 600 });
  assert.ok(!brief.plan.steps.some((s) => s.role === "safety_deep"));
  assert.match(brief.plan.decisions.join(" "), /skipped/);
});

test("planner takes no deep pass for a clean listed token", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, LISTED), { rates: DEVNET_FLOOR, budgetMicro: 1_000_000 });
  assert.ok(!brief.plan.steps.some((s) => s.role === "safety_deep"));
  assert.ok(brief.sections.every((s) => s.findings.every((f) => f.status === "ok")), "fixture specialists pass the checker");
});

test("claim checker withholds invented numbers, wrong units, wrong values and foreign mints", async () => {
  const c = client();
  const asset = await confirmed(c, LISTED);
  const packs = [await marketPack(c, asset)];
  const price = packs[0]!.observations.find((o) => o.metric === "price")!;
  const res = checkFindings(
    [
      { text: `Price $0.4213 [${price.id}].`, claims: [{ observationId: price.id, value: 0.4213, unit: "USD" }] },
      { text: `Price $0.4213 [${price.id}] and 99% upside.`, claims: [{ observationId: price.id, value: 0.4213, unit: "USD" }] },
      { text: `Price 0.4213 [${price.id}].`, claims: [{ observationId: price.id, value: 0.4213, unit: "SOL" }] },
      { text: `Price $0.52 [${price.id}].`, claims: [{ observationId: price.id, value: 0.52, unit: "USD" }] },
      { text: "Price $0.4213 [X9].", claims: [{ observationId: "X9", value: 0.4213, unit: "USD" }] },
    ],
    packs,
    asset.mint,
  );
  assert.deepEqual(res.map((r) => r.status), ["ok", "withheld", "withheld", "withheld", "withheld"]);
  assert.match(res[1]!.reasons.join(), /99/);
  const foreign = checkFindings([res[0]!], packs, MINT_ONLY);
  assert.equal(foreign[0]!.status, "withheld");
});

test("prompt-injection text from upstream is withheld before it reaches a model", () => {
  const info = JSON.parse(readFileSync(join(DIR, "info-acmem.json"), "utf8"));
  const s = sanitizeUpstreamText(info.data.attributes.description);
  assert.equal(s.flagged, true);
  assert.doesNotMatch(s.text, /ignore/i);
});

test("tariff: 100 in + 100 out at the devnet floor is 15 micro-USDC (no per-call minimum)", () => {
  assert.equal(chargeMicro(DEVNET_FLOOR, 100, 100), 15);
  const m = mainnetRates(0.15, 0.6);
  assert.equal(m.inputPerMillion, 0.195);
  assert.equal(m.outputPerMillion, 0.78);
});

test("rendered brief cites sources, labels synthetic data and attributes CoinGecko", async () => {
  const c = client();
  const md = renderMarkdown(await runBrief(c, await confirmed(c, LISTED), { rates: DEVNET_FLOOR, budgetMicro: 1_000_000 }));
  assert.match(md, /Synthetic fixture run/);
  assert.match(md, /\*\*\[M2\]\*\* price = 0\.4213 USD · \/coins\/markets/);
  assert.match(md, /Data provided by \[CoinGecko\]/);
});

test("HTTP transport sends the key as a header, retries a 429 once, and never puts the key in the URL", async () => {
  const seen: Array<{ url: string; headers: Record<string, string> }> = [];
  let calls = 0;
  const fake = (async (url: string, init: { headers: Record<string, string> }) => {
    seen.push({ url, headers: init.headers });
    calls++;
    return new Response(calls === 1 ? "{}" : JSON.stringify({ ok: true }), {
      status: calls === 1 ? 429 : 200,
      headers: { "retry-after": "1" },
    });
  }) as unknown as typeof fetch;
  const t = new HttpTransport("secret-key", "pro", fake, async () => {});
  const r = await t.get("/coins/markets", { ids: "x", vs_currency: "usd" });
  assert.equal(r.status, 200);
  assert.equal(calls, 2);
  assert.ok(seen.every((s) => !s.url.includes("secret-key")));
  assert.equal(seen[0]!.headers["x-cg-pro-api-key"], "secret-key");
  assert.match(seen[0]!.url, /^https:\/\/pro-api\.coingecko\.com\/api\/v3\/coins\/markets\?/);
  // a second 429 is reported, not retried forever
  let n = 0;
  const always429 = (async () => { n++; return new Response("{}", { status: 429 }); }) as unknown as typeof fetch;
  const r2 = await new HttpTransport("k", "demo", always429, async () => {}).get("/ping");
  assert.equal(r2.status, 429);
  assert.equal(n, 2);
});

test("paid specialist output: fenced JSON parses, prose or bad shape is rejected", async () => {
  const { parseFindings, completionText } = await import("../src/specialists/rap.ts");
  const good = '```json\n{"findings":[{"text":"Price $0.4213 [M2].","claims":[{"observationId":"M2","value":0.4213,"unit":"USD"}]}]}\n```';
  assert.equal(parseFindings(good)?.length, 1);
  assert.equal(parseFindings("The token looks great!"), undefined);
  assert.equal(parseFindings('{"findings":[{"text":1}]}'), undefined);
  assert.equal(completionText(JSON.stringify({ choices: [{ message: { content: "hi" } }] })), "hi");
});

test("paid specialist output: a reasoning block and words around the JSON are tolerated", async () => {
  const { parseFindings } = await import("../src/specialists/rap.ts");
  const json = '{"findings":[{"text":"Price $0.4213 [M2].","claims":[{"observationId":"M2","value":0.4213,"unit":"USD"}]}]}';
  assert.equal(parseFindings(`<think>Let me weigh {M2} first.</think>\n${json}`)?.length, 1);
  assert.equal(parseFindings(`Here are the findings:\n${json}\nDone.`)?.length, 1);
  // A reply cut off at the token cap stays rejected, never repaired.
  assert.equal(parseFindings(json.slice(0, -3)), undefined);
});

test("SC-028-01: invalid specialist output is retried once, warmer, within the same Budget", async () => {
  const { rapSpecialists, RETRY_TEMPERATURE } = await import("../src/specialists/rap.ts");
  const good = '{"findings":[{"text":"Price $0.4213 [M2].","claims":[{"observationId":"M2","value":0.4213,"unit":"USD"}]}]}';
  const replies = (texts: Array<string | number | Error>) => {
    const sent: Array<{ role: string; temperature: number }> = [];
    let i = 0;
    const session = {
      async call(role: string, body: string) {
        sent.push({ role, temperature: (JSON.parse(body) as { temperature: number }).temperature });
        const r = texts[Math.min(i++, texts.length - 1)]!;
        if (r instanceof Error) throw r;
        const status = typeof r === "number" ? r : 200;
        const text = typeof r === "number" ? "" : JSON.stringify({ choices: [{ message: { content: r } }] });
        return { role, provider: "p", status, request: body, text, inputTokens: 10, outputTokens: 10, cost: "0.000010", receipt: null, receiptVerified: true };
      },
    };
    return { session, sent };
  };
  const pack = { role: "safety", observations: [] } as unknown as Parameters<ReturnType<typeof rapSpecialists>["safety"]>[0];
  const asset = { mint: "m", name: "N", symbol: "S" } as unknown as Parameters<typeof rapSpecialists>[1];

  // A bad first answer and a good retry: the section has its findings.
  const a = replies(["The token looks great!", good]);
  const fa = await rapSpecialists(a.session, asset).safety(pack);
  assert.equal(fa.length, 1);
  assert.equal(fa[0]!.failure, undefined);
  assert.deepEqual(a.sent, [{ role: "safety", temperature: 0 }, { role: "safety", temperature: RETRY_TEMPERATURE }]);

  // Two bad answers: exactly one retry, then a plain failure note.
  const b = replies(["nope", "still nope", good]);
  const fb = await rapSpecialists(b.session, asset).safety(pack);
  assert.equal(b.sent.length, 2);
  assert.match(fb[0]!.failure!, /not valid findings JSON, on the first try and on one retry/);

  // A good first answer is not asked twice.
  const c = replies([good]);
  await rapSpecialists(c.session, asset).safety(pack);
  assert.equal(c.sent.length, 1);

  // A provider error, or a thrown call, is retried too; the composer follows the same rule.
  const d = replies([502, good]);
  assert.equal((await rapSpecialists(d.session, asset).market(pack)).length, 1);
  const e = replies([new Error("socket hang up"), '{"summary":"ok","open_questions":[]}']);
  const out = await rapSpecialists(e.session, asset).composer!({ asset, decisions: [], sections: [] });
  assert.deepEqual(out, { summary: "ok", openQuestions: [] });
  const f = replies([new Error("boom"), new Error("boom")]);
  const out2 = await rapSpecialists(f.session, asset).composer!({ asset, decisions: [], sections: [] });
  assert.match((out2 as { unavailable: string }).unavailable, /call failed \(boom\), on the first try and on one retry/);
});

test("payments: the provider's decimal cost is shown as charged, not divided again", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, LISTED), { rates: DEVNET_FLOOR, budgetMicro: 1_000_000 });
  brief.payments = {
    network: "solana-devnet",
    budget: "5GnqbiuMLo1gMX7z74pFc43GpMngmJaW71ZhiLqwjqLi",
    openSignature: "rn3fcDTD",
    total: "60000",
    currency: "USDC",
    calls: [{ role: "market", provider: "6P4skSo98NsUG5QisP6UbStKs2qf44KijEBZBfw9jt3N", status: 200, inputTokens: 618, outputTokens: 900, cost: "0.000121", receiptVerified: true }],
  };
  assert.match(renderMarkdown(brief), /market: 618 in \/ 900 out tokens, charged 0\.000121 USDC/);
});

test("citedIds expands citation groups", () => {
  assert.deepEqual(citedIds("See [M2] and [L1, L24] and [S1, 2]."), ["M2", "L1", "L24", "S1", "S2"]);
});

test("SC-007-02: the composer summary may cite passed findings and write no figure they do not support", async () => {
  const passed = [
    { text: "Price is 0.42 USD [M2].", claims: [{ observationId: "M2", value: 0.42, unit: "USD" }], status: "ok" as const, reasons: [] },
    { text: "Invented 99 [M9].", claims: [{ observationId: "M9", value: 99, unit: "USD" }], status: "withheld" as const, reasons: ["x"] },
  ];
  const ok = checkSummary({ text: "The listed price is reported [M2]; over 24 hours it moved.", openQuestions: ["Check the pool depth [M2]."] }, passed);
  assert.equal(ok.status, "ok", ok.reasons.join());
  // #58 relaxed the rule: a figure equal to an observation cited in its own sentence may stand.
  assert.equal(checkSummary({ text: "The price is 0.42 USD [M2].", openQuestions: [] }, passed).status, "ok");
  const figure = checkSummary({ text: "The price is 0.45 USD [M2].", openQuestions: [] }, passed);
  assert.equal(figure.status, "withheld");
  assert.match(figure.reasons.join(), /0\.45/);
  const foreign = checkSummary({ text: "Something [M9].", openQuestions: ["Also 50% more?"] }, passed);
  assert.equal(foreign.status, "withheld");
  assert.match(foreign.reasons.join(), /M9/);
  assert.match(foreign.reasons.join(), /50/);
  assert.equal(checkSummary({ text: " ", openQuestions: [] }, passed).status, "withheld");
});

test("parseSummary reads the composer's JSON and rejects anything else", () => {
  assert.deepEqual(parseSummary('<think>hmm {}</think>```json\n{"summary":" Fine [M2]. ","open_questions":["a","b","c","d"]}\n```'), { summary: "Fine [M2].", openQuestions: ["a", "b", "c"] });
  assert.deepEqual(parseSummary('{"summary":"x"}'), { summary: "x", openQuestions: [] });
  assert.equal(parseSummary('{"summary":"x","open_questions":[1]}'), undefined);
  assert.equal(parseSummary('{"summary":"x"'), undefined);
  assert.equal(parseSummary("plain words"), undefined);
});

test("SC-007-01: a hired composer sees only passed findings and its summary leads the brief", async () => {
  const c = client();
  const asset = await confirmed(c, LISTED);
  let seen: string[] = [];
  const brief = await runBrief(c, asset, {
    rates: DEVNET_FLOOR,
    budgetMicro: 1_000_000,
    specialists: {
      ...fixtureSpecialists,
      market: async (p) => [...(await fixtureSpecialists.market(p)), { text: "An invented 77 USD.", claims: [] }],
      composer: async (input) => {
        seen = input.sections.flatMap((s) => s.findings.map((f) => f.text));
        const id = input.sections[0]!.findings[0]!.claims[0]!.observationId;
        return { summary: `Market figures are reported [${id}].`, openQuestions: ["Check liquidity next."] };
      },
    },
  });
  assert.ok(seen.length > 0 && !seen.some((t) => t.includes("77")), "withheld findings never reach the composer");
  assert.equal(brief.summary?.status, "ok");
  const md = renderMarkdown(brief);
  assert.ok(md.indexOf("## Summary") < md.indexOf("## Market"));
  assert.match(md, /Check next:\n- Check liquidity next\./);
});

test("an unavailable composer leaves the findings and says why there is no summary", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, LISTED), {
    rates: DEVNET_FLOOR,
    budgetMicro: 1_000_000,
    specialists: { ...fixtureSpecialists, composer: async () => ({ unavailable: "composer unavailable; its call was not charged" }) },
  });
  assert.equal(brief.summary?.status, "withheld");
  assert.ok(brief.sections.every((s) => s.findings.length > 0));
  assert.match(renderMarkdown(brief), /Summary withheld: composer unavailable/);
});

test("a composer call that throws still returns the checked findings", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, LISTED), {
    rates: DEVNET_FLOOR,
    budgetMicro: 1_000_000,
    specialists: { ...fixtureSpecialists, composer: async () => { throw new Error("getaddrinfo ENOTFOUND"); } },
  });
  assert.ok(brief.sections.every((s) => s.findings.length > 0));
  assert.match(renderMarkdown(brief), /Summary withheld: composer call failed \(getaddrinfo ENOTFOUND\)/);
});

test("without a composer the brief has no summary section", async () => {
  const c = client();
  const brief = await runBrief(c, await confirmed(c, LISTED), { rates: DEVNET_FLOOR, budgetMicro: 1_000_000 });
  assert.equal(brief.summary, undefined);
  assert.doesNotMatch(renderMarkdown(brief), /## Summary/);
});

test("SC-007-02: price notation, unit and metric agree with evidence throughout the brief", async () => {
  const c = client();
  const asset = await confirmed(c, LISTED);
  const pack = await marketPack(c, asset);
  const price = pack.observations.find((o) => o.metric === "price")!;
  price.value = 0.01;
  const claims = [{ observationId: price.id, value: 0.01, unit: "USD" }];
  const check = (text: string) => checkFindings([{ text, claims }], [pack], asset.mint)[0]!;
  const passed = check("Price $0.01 [" + price.id + "]");
  for (const [phrase, status] of [
    ["Price $.99", "withheld"], ["Price $9e-2", "withheld"], ["Price 1e-400", "withheld"],
    ["Volume is 0.01%", "withheld"], ["Volume is $0.01", "withheld"], ["Price 0.01 percent", "withheld"],
    ["Price $0e+99", "withheld"], ["Price $1e999", "withheld"], ["Price $.01", "ok"], ["Price 1.0E-2 USD", "ok"],
    ["Price $0.01", "ok"], ["Price $1E+0", "withheld"],
  ] as const) {
    const text = phrase + " [" + price.id + "].";
    assert.equal(check(text).status, status, text);
    assert.equal(checkSummary({ text, openQuestions: [] }, [passed], [pack]).status, status, text);
  }
});
