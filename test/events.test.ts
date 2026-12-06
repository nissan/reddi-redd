import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { EventLog, redact, roleForEndpoint } from "../src/events.ts";
import { runLocalBrief, watchCoinGecko } from "../src/runner.ts";
import { fixtureSpecialists, runBrief } from "../src/run.ts";
import { renderMarkdown } from "../src/brief.ts";
import { DEVNET_FLOOR } from "../src/tariff.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;

async function setup() {
  const client = new CoinGeckoClient(new FixtureTransport(DIR));
  const log = new EventLog();
  watchCoinGecko(client, log.emit);
  const r = await resolve(client, MINTS.acme_protocol_listed!);
  if (r.kind !== "candidates") throw new Error("expected candidates");
  return { client, log, asset: await confirm(client, r.candidates[0]!, "mint") };
}

test("a run emits one ordered, typed event per hop, ending in run.finished", async () => {
  const { client, log, asset } = await setup();
  await runLocalBrief(client, asset, log.emit);
  const types = log.events.map((e) => e.type);
  assert.deepEqual(log.events.map((e) => e.seq), types.map((_, i) => i + 1));
  assert.equal(types.at(-1), "run.finished");
  assert.ok(types.indexOf("plan.quoted") < types.indexOf("specialist.request"));
  for (const role of ["market", "liquidity", "safety"]) {
    const req = log.events.findIndex((e) => e.type === "specialist.request" && e.role === role);
    const res = log.events.findIndex((e) => e.type === "specialist.response" && e.role === role);
    const chk = log.events.findIndex((e) => e.type === "findings.checked" && e.role === role);
    assert.ok(req >= 0 && req < res && res < chk, `${role} request, response, check in order`);
  }
  assert.ok(log.events.some((e) => e.type === "coingecko.call" && e.role === "market"), "CoinGecko hops are attributed to the role they feed");
  const local = log.events.find((e) => e.type === "specialist.response");
  assert.ok(local && local.type === "specialist.response" && local.provider === "local-fixture" && local.costUsdc === "0", "fixture hops claim no charge");
});

test("endpoints map to the specialist whose evidence they feed", () => {
  assert.equal(roleForEndpoint("/coins/markets"), "market");
  assert.equal(roleForEndpoint("/coins/solana/contract/abc"), "market");
  assert.equal(roleForEndpoint("/onchain/networks/solana/tokens/abc/pools"), "liquidity");
  assert.equal(roleForEndpoint("/onchain/networks/solana/tokens/abc/info"), "safety");
  assert.equal(roleForEndpoint("/onchain/networks/solana/tokens/abc/top_holders"), "safety");
  assert.equal(roleForEndpoint("/onchain/search/pools"), "planner");
});

test("SC-022-08: stored events carry no keys, keyed RPC URLs or keypairs", () => {
  const log = new EventLog();
  const keypair = `[${Array.from({ length: 64 }, (_, i) => i).join(",")}]`;
  log.emit({
    type: "run.finished",
    ok: false,
    error: `fetch https://devnet.helius-rpc.com/?api-key=abcd1234-secret failed; header x-cg-pro-api-key: CG-secretkey; Bearer sk-or-v1-deadbeef; key ${keypair}`,
    totalChargedUsdc: "0",
  });
  const stored = JSON.stringify(log.events);
  for (const leak of ["abcd1234-secret", "CG-secretkey", "deadbeef", "63]"]) assert.ok(!stored.includes(leak), `leaked ${leak}`);
  assert.match(stored, /api-key=\[redacted\]/);
});

test("redact leaves ordinary text alone", () => {
  const s = "Budget 4XexY6tSEZx5DMBFSNP22645hV81UJeaEi1BSe46o5ya opened at https://explorer.solana.com/tx/abc?cluster=devnet";
  assert.equal(redact(s), s);
});

test("a composer error is redacted before it reaches the brief", async () => {
  const { client, asset } = await setup();
  const brief = await runBrief(client, asset, {
    rates: DEVNET_FLOOR,
    budgetMicro: 1_000_000,
    specialists: { ...fixtureSpecialists, composer: async () => { throw new Error("fetch https://rpc.example/?api-key=topsecret failed"); } },
  });
  const md = renderMarkdown(brief);
  assert.doesNotMatch(md, /topsecret/);
  assert.match(md, /api-key=\[redacted\]/);
});

test("summary checker folds unicode dashes so '24‑hour' is a time window, not a figure", async () => {
  const { proseNumbers } = await import("../src/claims.ts");
  assert.deepEqual(proseNumbers("a 24‑hour window, 24–hour volume, 24 hours"), []);
  assert.deepEqual(proseNumbers("holds 64 % [S4] and 12 pools"), ["64", "12"]);
});

test("a specialist that produced no usable findings is withheld, not passed", async () => {
  const { checkFindings } = await import("../src/claims.ts");
  const [f] = checkFindings([{ text: "", claims: [], failure: "safety specialist output was not valid findings JSON" }], [], "m");
  assert.equal(f!.status, "withheld");
  assert.deepEqual(f!.reasons, ["safety specialist output was not valid findings JSON"]);
});

test("a cited score's scale ('out of 100' for score/100) is not an uncited figure", async () => {
  const { checkFindings } = await import("../src/claims.ts");
  const obs = { id: "S5", mint: "m", unit: "score/100", value: 89.6103896103896 };
  const packs = [{ observations: [obs] }] as never;
  const claims = [{ observationId: "S5", value: 89.61, unit: "score/100" }];
  const [ok] = checkFindings([{ text: "The GT score is 89.61 out of 100 [S5].", claims }], packs, "m");
  assert.equal(ok!.status, "ok", ok!.reasons.join("; "));
  // Without a scaled claim, 100 is still a figure that needs evidence.
  const [bad] = checkFindings([{ text: "Holders exceed 100 [S5].", claims: [] }], packs, "m");
  assert.equal(bad!.status, "withheld");
  // A stray 200 next to a score/100 claim is still uncited.
  const [stray] = checkFindings([{ text: "The GT score is 89.61 of 200 [S5].", claims }], packs, "m");
  assert.equal(stray!.status, "withheld");
});
