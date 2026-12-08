/** Check my wallet (issue #61, REDD-030): SC-030-01..04 on the synthetic wallet and a stubbed RPC. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { checkHoldings, parseTokenAccounts, readHoldings, riskOf, SYNTHETIC_WALLET, TOKEN_PROGRAMS } from "../src/holdings.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const ACMEP = "F8ZJwgFP3Nihc39goyHXNfdTtgMauw6bEMjSpn6P94Lp";
const ACMEM = "7Mt9dQr4hN8U2jDy22qiixiBYJNv7LybExtBRVY6wtYz";

const acct = (mint: string, ui: string) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { uiAmountString: ui } } } } } });

test("SC-030-01: holdings with CoinGecko pools are listed with a safety baseline each", async () => {
  const c = new CoinGeckoClient(new FixtureTransport(DIR));
  const r = await checkHoldings(c, SYNTHETIC_WALLET);
  assert.deepEqual(r.checked.map((h) => h.mint).sort(), [ACMEP, ACMEM].sort());
  for (const h of r.checked) assert.ok(h.baseline, `${h.symbol} has a baseline`);
  assert.equal(r.unsupported, 1, "the token with no pools is skipped and counted");
  // Riskiest first: Acme Meme has a live mint authority and a low GeckoTerminal score.
  assert.equal(r.suggestion, ACMEM);
  assert.equal(r.checked[0]!.baseline!.mintAuthority, "live");
  assert.match(r.message, /mint authority is live/);
  assert.equal(r.checked[1]!.risk, 0);
  // Call budget: one price call and one info call per priced holding.
  assert.equal(c.requests.length, 3);
});

test("SC-030-03: reading the wallet only calls getTokenAccountsByOwner, never a signing or sending method", async () => {
  const methods: string[] = [];
  const fake = (async (_url: string, init: { body: string }) => {
    const b = JSON.parse(init.body) as { method: string; params: [string, { programId: string }] };
    methods.push(b.method);
    const value = b.params[1].programId === TOKEN_PROGRAMS[0] ? [acct(ACMEP, "10"), acct(ACMEP, "5"), acct(ACMEM, "0")] : [acct(ACMEM, "7.5")];
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value } }));
  }) as unknown as typeof fetch;
  const h = await readHoldings("https://rpc.example", "9psLeV9ZkvE5ATnTo9741jSy8MmutL2RutbCoPCGGDN", fake);
  assert.deepEqual(new Set(methods), new Set(["getTokenAccountsByOwner"]));
  assert.deepEqual(h.sort((a, b) => a.mint.localeCompare(b.mint)), [{ mint: ACMEM, amount: 7.5 }, { mint: ACMEP, amount: 15 }].sort((a, b) => a.mint.localeCompare(b.mint)));
});

test("SC-030-04: an empty wallet or one with no supported tokens says there is nothing to check", async () => {
  const c = new CoinGeckoClient(new FixtureTransport(DIR));
  const empty = await checkHoldings(c, []);
  assert.equal(empty.suggestion, null);
  assert.match(empty.message, /nothing to check/);
  assert.equal(c.requests.length, 0, "no CoinGecko call for an empty wallet");
  assert.deepEqual(parseTokenAccounts({ value: [acct(ACMEP, "0")] }), [], "zero balances are not holdings");
});

test("the baseline treats missing authorities as unknown, not safe", () => {
  assert.equal(riskOf(null).risk, 1);
  const r = riskOf({ mint_authority: "no", freeze_authority: "yes", holders: { distribution_percentage: { top_10: "61.5" } }, gt_score: 80 });
  assert.equal(r.risk, 5);
  assert.deepEqual(r.flags, ["freeze authority is live: balances can be frozen", "top ten addresses hold 61.5%"]);
  assert.ok(riskOf({}).flags.includes("authorities not reported"));
});
