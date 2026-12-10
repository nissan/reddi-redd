/** Readable brief (#58, UC-027) and sentence-by-sentence audit (#42, UC-023). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { answers, RULES } from "../src/answers.ts";
import { checkFindings, checkSummary, sentences, type CheckedFinding } from "../src/claims.ts";
import type { EvidencePack, Observation } from "../src/evidence/types.ts";
import { readable, readableText } from "../src/format.ts";
import { signedReceipt } from "../src/receipts.ts";
import { buildView, toMicro } from "../src/view.ts";
import { verifyReceipt, base58 } from "../lib/client/receipt.ts";
import type { Recording } from "../src/verify/recording.ts";

const rec = JSON.parse(readFileSync(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url), "utf8")) as Recording;
const payee = (role: string) => rec.providers.find((p) => p.role === role)!.payee;
const receipts = Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payee(c.role))]));

const MINT = "Mint111111111111111111111111111111111111111";
let n = 0;
function obs(metric: string, unit: string, value: Observation["value"], extra: Partial<Observation> = {}): Observation {
  return {
    id: `${metric[0]!.toUpperCase()}${++n}`, chain: "solana", mint: MINT, metric, unit, value, coverage: value === null ? "missing" : "present",
    source: { endpoint: "/onchain/networks/solana/tokens/x/info", query: {}, pointer: "/x", retrievedAt: "2026-12-08T00:00:00Z", snapshotDigest: "d".repeat(64), synthetic: true },
    ...extra,
  };
}
const pack = (role: EvidencePack["role"], observations: Observation[]): EvidencePack => ({ role, mint: MINT, observations });
const ok = (text: string, claims: CheckedFinding["claims"]): CheckedFinding => ({ text, claims, status: "ok", reasons: [] });

test("SC-027-01: the brief opens with market, liquidity and safety answers, each with a status and citations", () => {
  const v = buildView(rec.brief, receipts);
  assert.deepEqual(v.answers.map((a) => a.key), ["market", "liquidity", "safety"]);
  for (const a of v.answers) {
    assert.ok(["clear", "caution", "unknown"].includes(a.status));
    assert.ok(a.points.length > 0 && a.points.every((p) => p.ids.every((id) => v.observations[id])), `${a.key} cites known evidence`);
  }
  assert.equal(v.answers[0]!.status, "clear");
  assert.equal(v.answers[2]!.status, "caution", "JUP's top ten hold 64.7%, over the rule's 50%");
});

test("SC-027-02: a market cap of 684887944 USD reads $684.9M and its citation keeps the exact value", () => {
  assert.equal(readable(684887944, "USD", "market_cap"), "$684.9M");
  const cap = obs("market_cap", "USD", 684887944);
  const b = { ...rec.brief, packs: [pack("market", [cap])], sections: [{ role: "market", findings: [ok(`The market cap is 684887944 USD [${cap.id}].`, [{ observationId: cap.id, value: 684887944, unit: "USD" }])] }] };
  const v = buildView(b);
  assert.equal(v.sections[0]!.sentences[0]!.text, `The market cap is $684.9M [${cap.id}].`);
  assert.equal(v.sections[0]!.sentences[0]!.original, `The market cap is 684887944 USD [${cap.id}].`);
  assert.equal(v.observations[cap.id]!.exact, "684887944 USD");
  assert.equal(v.observations[cap.id]!.readable, "$684.9M");
});

test("readable figures: prices keep cents, shares one decimal, counts grouped, scores out of 100", () => {
  assert.equal(readable(0.209713, "USD", "price"), "$0.2097");
  assert.equal(readable(64.6757, "percent"), "64.7%");
  assert.equal(readable(-3.214, "percent"), "-3.21%");
  assert.equal(readable(825126, "count"), "825,126");
  assert.equal(readable(89.6103896103896, "score/100"), "89.6/100");
  assert.equal(readable(1421195.76, "USD", "pool_reserve"), "$1.42M");
  assert.equal(readable(null, "USD"), "unavailable");
  assert.equal(readable("none", "authority"), "none set");
  // A control that is not an address (an immutable program) reads as itself, not as a clipped address.
  assert.equal(readable("immutable", "authority"), "immutable");
  assert.equal(readable("61aq585V8cR2sZBeawJFt2NPqmN7zDi1sws4KLs5xHXV", "authority"), "set (61aq…xHXV)");
  // Only figures that match a checked claim are rewritten, with that claim's unit.
  assert.equal(readableText("Holds 64.6757 percent [S4] across 12 wallets.", [{ observationId: "S4", value: 64.6757, unit: "percent" }]), "Holds 64.7% [S4] across 12 wallets.");
});

test("SC-027-03: a summary may state 64.7% when the cited observation is 64.675 percent", () => {
  const top10 = obs("top10_holder_share", "percent", 64.675);
  const passed = [ok(`The top ten hold 64.675 percent [${top10.id}].`, [{ observationId: top10.id, value: 64.675, unit: "percent" }])];
  const s = checkSummary({ text: `The top ten holders own 64.7% of supply [${top10.id}].`, openQuestions: [] }, passed, [pack("safety", [top10])]);
  assert.equal(s.status, "ok", s.reasons.join("; "));
  const compact = obs("market_cap", "USD", 684887944);
  const p2 = [ok(`Cap [${compact.id}].`, [{ observationId: compact.id, value: 684887944, unit: "USD" }])];
  assert.equal(checkSummary({ text: `Market cap is $684.9M [${compact.id}].`, openQuestions: [] }, p2, [pack("market", [compact])]).status, "ok");
});

test("SC-027-04: a summary number with no matching citation is withheld with the reason", () => {
  const top10 = obs("top10_holder_share", "percent", 64.675);
  const passed = [ok(`Top ten [${top10.id}].`, [{ observationId: top10.id, value: 64.675, unit: "percent" }])];
  const packs = [pack("safety", [top10])];
  const wrong = checkSummary({ text: `The top ten holders own 70% [${top10.id}].`, openQuestions: [] }, passed, packs);
  assert.equal(wrong.status, "withheld");
  assert.match(wrong.reasons.join(), /number 70 matches no observation cited in its sentence/);
  // Right number, but cited in another sentence: still withheld.
  const elsewhere = checkSummary({ text: `Holders are concentrated [${top10.id}]. They own 64.7%.`, openQuestions: [] }, passed, packs);
  assert.equal(elsewhere.status, "withheld");
  // Whole-number rounding: 64.675 rounds to 65, not 64.
  assert.equal(checkSummary({ text: `They own 64% [${top10.id}].`, openQuestions: [] }, passed, packs).status, "withheld");
  assert.equal(checkSummary({ text: `They own 65% [${top10.id}].`, openQuestions: [] }, passed, packs).status, "ok");
});

test("SC-027-05: the safety answer is caution when the top ten exceed the limit, whatever the model wrote", () => {
  const packs = [
    pack("safety", [
      obs("mint_authority", "authority", "none"),
      obs("freeze_authority", "authority", "none"),
      obs("top10_holder_share", "percent", RULES.maxTop10Pct + 0.1),
    ]),
  ];
  // answers() never reads findings: there is nothing a specialist can write to change it.
  const safety = answers(packs).find((a) => a.key === "safety")!;
  assert.equal(safety.status, "caution");
  assert.ok(safety.points.some((p) => p.flag && /Concentrated/.test(p.text)));
  const calm = answers([pack("safety", [obs("mint_authority", "authority", "none"), obs("freeze_authority", "authority", "none"), obs("top10_holder_share", "percent", 20)])]);
  assert.equal(calm.find((a) => a.key === "safety")!.status, "clear");
  const live = answers([pack("safety", [obs("mint_authority", "authority", "live"), obs("freeze_authority", "authority", "none"), obs("top10_holder_share", "percent", 20)])]);
  assert.equal(live.find((a) => a.key === "safety")!.status, "caution");
  const missing = answers([pack("safety", [obs("mint_authority", "authority", null), obs("freeze_authority", "authority", "none"), obs("top10_holder_share", "percent", 20)])]);
  assert.equal(missing.find((a) => a.key === "safety")!.status, "unknown");
});

test("market and liquidity rules: thin volume and thin pools are caution; no figures is unknown", () => {
  const thin = answers([pack("market", [obs("price", "USD", 1), obs("volume_24h", "USD", RULES.minVolume24hUsd - 1)]), pack("liquidity", [obs("pool_reserve", "USD", RULES.minDeepestReserveUsd - 1)])]);
  assert.equal(thin[0]!.status, "caution");
  assert.equal(thin[1]!.status, "caution");
  const none = answers([pack("market", []), pack("liquidity", [])]);
  assert.equal(none[0]!.status, "unknown");
  assert.equal(none[1]!.status, "unknown");
});

test("the finding checker now reads compact figures, so '$700M' cannot slip past a 696114402 USD claim", () => {
  const cap = obs("market_cap", "USD", 696114402);
  const packs = [pack("market", [cap])];
  const claims = [{ observationId: cap.id, value: 696114402, unit: "USD" }];
  const [bad] = checkFindings([{ text: `Market cap is $700M [${cap.id}].`, claims }], packs, MINT);
  assert.equal(bad!.status, "withheld");
  assert.match(bad!.reasons.join(), /\$700M/);
  const [good] = checkFindings([{ text: `Market cap is $696.1M [${cap.id}].`, claims }], packs, MINT);
  assert.equal(good!.status, "ok", good!.reasons.join());
  const [words] = checkFindings([{ text: `Market cap is 696 million USD [${cap.id}].`, claims }], packs, MINT);
  assert.equal(words!.status, "ok", words!.reasons.join());
});

test("sentences split on full stops, not decimal points, and keep trailing citations", () => {
  assert.deepEqual(sentences("Price is 0.42 USD [M2]. It moved. [M5] Then more."), ["Price is 0.42 USD [M2].", "It moved. [M5]", "Then more."]);
});

test("SC-023-01: a tapped market sentence shows endpoint, pointer, value, unit, retrieval time and digest", () => {
  const v = buildView(rec.brief, receipts);
  const s = v.sections.find((x) => x.role === "market")!.sentences.find((x) => x.ids.includes("M3"))!;
  const o = v.observations["M3"]!;
  assert.equal(o.endpoint, "/coins/markets");
  assert.ok(o.pointer.startsWith("/0/market_cap"));
  assert.equal(o.exact, "696114402 USD");
  assert.ok(o.retrievedAt && o.digest.length === 64);
  assert.match(s.text, /\$696\.1M/);
  assert.deepEqual(s.claims, [{ id: "M3", written: "696114402 USD", observed: "696114402 USD", ok: true }]);
});

test("SC-023-02: a withheld sentence stays visible, unrounded, with the checker's reason", () => {
  const cap = obs("market_cap", "USD", 696114402);
  const packs = [pack("market", [cap])];
  const checked = checkFindings([{ text: `Market cap is 900000000 USD [${cap.id}].`, claims: [{ observationId: cap.id, value: 900000000, unit: "USD" }] }], packs, MINT);
  const v = buildView({ ...rec.brief, packs, sections: [{ role: "market", findings: checked }] });
  const s = v.sections[0]!.sentences[0]!;
  assert.equal(s.status, "withheld");
  assert.equal(s.text, `Market cap is 900000000 USD [${cap.id}].`);
  assert.match(s.reasons.join(), /is 696114402, claim says 900000000/);
  assert.equal(s.claims[0]!.ok, false);
  assert.equal(v.sections[0]!.withheld, 1);
  assert.equal(v.checker.withheld, 1);
});

test("SC-023-03: each recorded charge's receipt verifies in WebCrypto against the provider's key and names the Budget", async () => {
  const v = buildView(rec.brief, receipts);
  assert.equal(v.payments!.charges.length, 4);
  for (const c of v.payments!.charges) {
    const r = await verifyReceipt(c.receipt!, { provider: c.provider, budget: v.payments!.budget });
    assert.ok(r.ok, `${c.role}: ${r.ok ? "" : r.reason}`);
    if (r.ok) assert.equal(r.facts.budget, rec.budget.address);
  }
});

test("SC-023-04: altered receipt bytes, another provider's key or another Budget never verify", async () => {
  const c = buildView(rec.brief, receipts).payments!.charges[0]!;
  const tampered = { ...c.receipt!, canonical: c.receipt!.canonical.replace(/"inputTokens":"\d+"/, '"inputTokens":"1"') };
  assert.notEqual(tampered.canonical, c.receipt!.canonical);
  const t = await verifyReceipt(tampered, { provider: c.provider });
  assert.equal(t.ok, false);
  const other = await verifyReceipt(c.receipt!, { provider: payee("liquidity") });
  assert.equal(other.ok, false);
  const budget = await verifyReceipt(c.receipt!, { provider: c.provider, budget: "11111111111111111111111111111111" });
  assert.equal(budget.ok, false);
  const badSig = await verifyReceipt({ ...c.receipt!, signature: "not base64!" }, { provider: c.provider });
  assert.equal(badSig.ok, false);
  assert.equal((await verifyReceipt(c.receipt!, { provider: c.provider }, undefined as unknown as SubtleCrypto)).ok, true, "defaults to the global WebCrypto");
});

test("SC-023-05: the header total equals the specialist charges plus the CoinGecko data spend", () => {
  const v = buildView(rec.brief, receipts);
  const sum = rec.brief.payments!.calls.filter((c) => c.status === 200).reduce((a, c) => a + toMicro(c.cost), 0n);
  assert.equal(toMicro(v.cost.specialistsUsdc), sum);
  assert.equal(v.cost.totalUsdc, v.cost.specialistsUsdc);
  // Two observations from one x402 purchase count once; a second purchase adds.
  const pay = { scheme: "x402" as const, network: "solana", asset: "USDC", amount: "5000", payTo: "p", transaction: "tx1" };
  const a = obs("price", "USD", 1, {});
  a.source = { ...a.source, payment: pay };
  const b = obs("market_cap", "USD", 2);
  b.source = { ...b.source, payment: pay };
  const c = obs("volume_24h", "USD", 3);
  c.source = { ...c.source, payment: { ...pay, transaction: "tx2", amount: "1000" } };
  const v2 = buildView({ ...rec.brief, packs: [pack("market", [a, b, c])] });
  assert.equal(v2.cost.dataUsdc, "0.006000");
  assert.equal(toMicro(v2.cost.totalUsdc), sum + 6000n);
});

test("base58 decodes Solana addresses to 32 bytes", () => {
  assert.equal(base58(rec.providers[0]!.payee)!.length, 32);
  assert.equal(base58("11111111111111111111111111111111")!.length, 32);
  assert.equal(base58("0OIl"), undefined);
});

test("UC-027 step 5: the safety pack reads mint and freeze authority from the mint over Solana RPC and cites it", async () => {
  const { join } = await import("node:path");
  const { CoinGeckoClient } = await import("../src/evidence/coingecko.ts");
  const { FixtureTransport } = await import("../src/evidence/transport.ts");
  const { resolve, confirm } = await import("../src/mapping.ts");
  const { safetyPack } = await import("../src/packs.ts");
  const dir = join(import.meta.dirname, "..", "fixtures", "coingecko");
  const mints = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")).mints as Record<string, string>;
  const c = new CoinGeckoClient(new FixtureTransport(dir));
  const r = await resolve(c, mints.acme_protocol_listed!);
  if (r.kind !== "candidates") throw new Error("fixture did not resolve");
  const asset = await confirm(c, r.candidates[0]!, "mint");
  const account = (mintAuthority: string | null) => ({
    read: async (mint: string) => ({
      mint, rpc: "https://rpc.example", retrievedAt: "2026-12-08T00:00:00Z", digest: "a".repeat(64), synthetic: true,
      body: { result: { value: { owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: { parsed: { info: { mintAuthority, freezeAuthority: null } } } } } },
    }),
  });
  const set = await safetyPack(c, asset, { mintReader: account("Auth1111111111111111111111111111111111111111") });
  const onMint = set.observations.find((o) => o.metric === "onchain_mint_authority")!;
  assert.equal(onMint.value, "Auth1111111111111111111111111111111111111111");
  assert.equal(onMint.source.endpoint, "solana-rpc getAccountInfo");
  assert.equal(set.observations.find((o) => o.metric === "onchain_freeze_authority")!.value, "none");
  const a = answers([set]).find((x) => x.key === "safety")!;
  assert.equal(a.status, "caution");
  assert.ok(a.points[0]!.ids.includes(onMint.id), "the mint-authority point cites the on-chain read");
  // IDs of the CoinGecko observations do not move: the on-chain reads come after them. (The #113
  // observations are appended after the on-chain reads, so only the earlier ones are compared.)
  const plain = await safetyPack(c, asset);
  const before = plain.observations.slice(0, plain.observations.findIndex((o) => o.metric === "honeypot_flag"));
  assert.ok(before.length >= 5);
  for (const o of before) assert.equal(set.observations.find((x) => x.id === o.id)?.metric, o.metric);
  const onRead = set.observations.findIndex((o) => o.metric === "onchain_mint_authority");
  assert.ok(set.observations.findIndex((o) => o.metric === "honeypot_flag") > onRead, "#113 observations come after the on-chain reads");
  // A failed read is unknown, never "none".
  const down = await safetyPack(c, asset, { mintReader: { read: async () => { throw new Error("rpc down"); } } });
  const unknown = down.observations.find((o) => o.metric === "onchain_mint_authority")!;
  assert.equal(unknown.value, null);
  assert.equal(unknown.coverage, "missing");
});

test("a summary may say 'fell 3.2%' for -3.2 but may not flip a sign", () => {
  const ch = obs("price_change_24h", "percent", 3.2);
  const passed = [ok(`Moved 3.2 percent [${ch.id}].`, [{ observationId: ch.id, value: 3.2, unit: "percent" }])];
  assert.equal(checkSummary({ text: `It moved -3.2% [${ch.id}].`, openQuestions: [] }, passed, [pack("market", [ch])]).status, "withheld");
  const down = obs("price_change_24h", "percent", -3.2);
  const p2 = [ok(`Moved -3.2 percent [${down.id}].`, [{ observationId: down.id, value: -3.2, unit: "percent" }])];
  assert.equal(checkSummary({ text: `It fell 3.2% [${down.id}].`, openQuestions: [] }, p2, [pack("market", [down])]).status, "ok");
});

test("'top 10' is a rank label, not a figure, in findings and summaries; the share it holds is still checked", () => {
  const top10 = obs("top10_holder_share", "percent", 64.675);
  const packs = [pack("safety", [top10])];
  const claims = [{ observationId: top10.id, value: 64.675, unit: "percent" }];
  const [f] = checkFindings([{ text: `The top 10 holders own 64.7% [${top10.id}].`, claims }], packs, MINT);
  assert.equal(f!.status, "ok", f!.reasons.join());
  const [wrong] = checkFindings([{ text: `The top 10 holders own 70% [${top10.id}].`, claims }], packs, MINT);
  assert.equal(wrong!.status, "withheld");
  const s = checkSummary({ text: `Supply is concentrated in the top-10 holders [${top10.id}].`, openQuestions: [] }, [ok(`x [${top10.id}].`, claims)], packs);
  assert.equal(s.status, "ok", s.reasons.join());
  // A bare 10 with no rank word is still a figure that needs a citation.
  assert.equal(checkSummary({ text: `There are 10 pools [${top10.id}].`, openQuestions: [] }, [ok(`x [${top10.id}].`, claims)], packs).status, "withheld");
});

// Live run 5ea45bc1 (8 Dec): chips in place of numbers, doubled units, repeated values.
import { proseParts } from "../lib/client/prose.ts";

test("prose chips carry the figure only where the prose cites in place of a number", () => {
  const r: Record<string, string> = { M2: "$0.1992", S4: "64.7%", S1: "none set", S2: "none set", S6: "none set", L1: "$1.38M" };
  const show = (t: string) =>
    proseParts(t, (id) => r[id])
      .map((p) => ("text" in p ? p.text : p.value ? `{${p.value} ${p.id}}` : `{${p.id}}`))
      .join("");
  assert.equal(show("The price for Jupiter is [M2] USD."), "The price for Jupiter is {$0.1992 M2}.");
  assert.equal(show("The top 10 holders hold [S4]% of supply."), "The top 10 holders hold {64.7% S4} of supply.");
  assert.equal(show("The top 10 holders hold 64.7% [S4] of supply."), "The top 10 holders hold 64.7% {S4} of supply.");
  assert.equal(show("No mint or freeze authority is set [S1, S2, S6]."), "No mint or freeze authority is set {none set S1}{S2}{S6}.");
  assert.equal(show("Deepest pool $1.38M [L1], price [M2]."), "Deepest pool $1.38M {L1}, price {$0.1992 M2}.");
  assert.equal(show("Unknown [Z9] stays an id."), "Unknown {Z9} stays an id.");
});

test("a cited holder bucket's rank bounds are labels, not figures (run 50a43d39, 10 Dec); other bare numbers still fail", () => {
  const b11 = obs("holders_11_20_share", "percent", 6.1);
  const b21 = obs("holders_21_40_share", "percent", 4.3);
  const packs = [pack("safety", [b11, b21])];
  const claims = [{ observationId: b11.id, value: 6.1, unit: "percent" }, { observationId: b21.id, value: 4.3, unit: "percent" }];
  const [ok] = checkFindings([{ text: `Addresses ranked 11 to 20 hold 6.1% [${b11.id}] and those ranked 21 to 40 hold 4.3% [${b21.id}].`, claims }], packs, MINT);
  assert.equal(ok!.status, "ok", ok!.reasons.join());
  const [bad] = checkFindings([{ text: `Addresses ranked 11 to 30 hold 6.1% [${b11.id}].`, claims: claims.slice(0, 1) }], packs, MINT);
  assert.equal(bad!.status, "withheld");
  assert.match(bad!.reasons.join(), /number 30/);
  const [uncited] = checkFindings([{ text: "Addresses ranked 11 to 20 hold a lot." , claims: [] }], packs, MINT);
  assert.equal(uncited!.status, "withheld");
});

test("a count of one reads in the singular: 1 key, 1 signature, but 2 keys", () => {
  assert.equal(readable(1, "keys", "pq_exposed_keys"), "1 key");
  assert.equal(readable(1, "signatures", "pq_min_forged_keys"), "1 signature");
  assert.equal(readable(2, "signatures", "pq_min_forged_keys"), "2 signatures");
  assert.equal(readable(1, "bps"), "1 bps");
  assert.equal(readable(1, "account"), "1 account");
});

test("a figure the sentence already names is left as written, never given a second unit word", () => {
  const claims = [
    { observationId: "S36", value: 1, unit: "keys" },
    { observationId: "S33", value: 0, unit: "articles" },
    { observationId: "S1", value: 696114402, unit: "USD" },
  ] as never;
  const text = "one key: 1 key backs it, with 0 recent CoinGecko News articles, and 696114402 USD of volume.";
  assert.equal(readableText(text, claims), "one key: 1 key backs it, with 0 recent CoinGecko News articles, and $696.1M of volume.");
});
