import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePaymentRequiredHeader, encodePaymentResponseHeader, decodePaymentSignatureHeader } from "@x402/core/http";
import type { PaymentRequirements, SchemeNetworkClient } from "@x402/fetch";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { policyFromEnv, refusal, servedOverX402, SOLANA_MAINNET, USDC_MAINNET, X402Transport, type X402Policy } from "../src/evidence/x402.ts";
import { FixtureMintReader } from "../src/equity/mint.ts";
import { equityPack } from "../src/equity/pack.ts";
import { renderEquity } from "../src/equity/render.ts";
import { join } from "node:path";

const PAY_TO = "CGpayee1111111111111111111111111111111111111";
const TX = "5TxSig1111111111111111111111111111111111111111111111111111111111111111111111111111111";
const req = (over: Partial<PaymentRequirements> = {}): PaymentRequirements => ({
  scheme: "exact",
  network: SOLANA_MAINNET,
  asset: USDC_MAINNET,
  amount: "5000",
  payTo: PAY_TO,
  maxTimeoutSeconds: 60,
  extra: { feePayer: "Fee1111111111111111111111111111111111111111" },
  ...over,
});
const policy = (over: Partial<X402Policy> = {}): X402Policy => ({ maxPerCallMicro: 5000n, maxTotalMicro: 20_000n, maxCalls: 3, ...over });
const fresh = () => ({ calls: 0, spentMicro: 0n, payments: [] });

/** Stub signer: records that it was asked to sign, never touches a key or the network. */
function stubScheme() {
  const signed: PaymentRequirements[] = [];
  const scheme: SchemeNetworkClient = {
    scheme: "exact",
    async createPaymentPayload(x402Version, requirements) {
      signed.push(requirements);
      return { x402Version, payload: { transaction: "stub-signed-tx" } } as never;
    },
  };
  return { scheme, signed };
}

/** A fake CoinGecko x402 server: 402 with requirements, then 200 with a settlement header. */
function fakeServer(accepts: PaymentRequirements[], body: unknown) {
  const seen: Request[] = [];
  const fetchImpl = (async (input: Request | string, init?: RequestInit) => {
    const r = input instanceof Request ? input : new Request(input, init);
    seen.push(r);
    if (!r.headers.get("PAYMENT-SIGNATURE")) {
      const pr = { x402Version: 2, resource: { url: r.url, description: "", mimeType: "application/json" }, accepts };
      return new Response(JSON.stringify({}), { status: 402, headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(pr as never) } });
    }
    const settle = { success: true, transaction: TX, network: SOLANA_MAINNET, payer: "Payer111" };
    return new Response(JSON.stringify(body), { status: 200, headers: { "PAYMENT-RESPONSE": encodePaymentResponseHeader(settle as never) } });
  }) as unknown as typeof fetch;
  return { fetchImpl, seen };
}

test("SC-021-02: policy refuses other networks, mints, schemes and over-ceiling amounts", () => {
  assert.equal(refusal(req(), policy(), fresh()), undefined);
  assert.match(refusal(req({ network: "eip155:8453" }), policy(), fresh())!, /not Solana mainnet/);
  assert.match(refusal(req({ network: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" }), policy(), fresh())!, /not Solana mainnet/);
  assert.match(refusal(req({ asset: "So11111111111111111111111111111111111111112" }), policy(), fresh())!, /not mainnet USDC/);
  assert.match(refusal(req({ scheme: "upto" }), policy(), fresh())!, /not "exact"/);
  assert.match(refusal(req({ amount: "5001" }), policy(), fresh())!, /per-call ceiling/);
  assert.match(refusal(req({ amount: "1.5" }), policy(), fresh())!, /not an integer/);
  assert.match(refusal(req({ amount: "0" }), policy(), fresh())!, /not positive/);
});

test("SC-021-03: call cap, run total and kill switch stop payments", () => {
  assert.match(refusal(req(), policy({ maxCalls: 1 }), { calls: 1, spentMicro: 0n, payments: [] })!, /call cap/);
  assert.match(refusal(req(), policy(), { calls: 0, spentMicro: 16_000n, payments: [] })!, /run total/);
  assert.match(refusal(req(), policy({ killSwitch: () => "REDD_X402_KILL is set" }), fresh())!, /kill switch/);
  const env = policyFromEnv({ REDD_X402_KILL: "1" } as NodeJS.ProcessEnv);
  assert.equal(env.maxPerCallMicro, 5000n);
  assert.equal(env.maxTotalMicro, 50_000n);
  assert.match(env.killSwitch!()!, /REDD_X402_KILL/);
  assert.equal(policyFromEnv({} as NodeJS.ProcessEnv).killSwitch!(), undefined);
});

test("SC-021-01: a paid call carries its Solana settlement on the response", async () => {
  const { scheme, signed } = stubScheme();
  const { fetchImpl, seen } = fakeServer([req()], { data: { ok: 1 } });
  const t = new X402Transport({ scheme, policy: policy(), fetchImpl });
  const r = await t.get("/onchain/simple/networks/solana/token_price/Mint1", { include_total_reserve_in_usd: "true" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { data: { ok: 1 } });
  assert.equal(signed.length, 1);
  assert.equal(r.payment?.transaction, TX);
  assert.equal(r.payment?.amount, "5000");
  assert.equal(r.payment?.payTo, PAY_TO);
  assert.equal(t.ledger.spentMicro, 5000n);
  assert.equal(seen[0]!.url, "https://pro-api.coingecko.com/api/v3/x402/onchain/simple/networks/solana/token_price/Mint1?include_total_reserve_in_usd=true");
  assert.equal(seen[0]!.headers.get("x-cg-pro-api-key"), null, "no API key is sent over x402");
  const sig = decodePaymentSignatureHeader(seen[1]!.headers.get("PAYMENT-SIGNATURE")!);
  assert.equal((sig as { accepted?: { network?: string } }).accepted?.network ?? SOLANA_MAINNET, SOLANA_MAINNET);
});

test("SC-021-02: a 402 outside policy is refused without signing", async () => {
  for (const bad of [req({ network: "eip155:8453" }), req({ asset: "So11111111111111111111111111111111111111112" }), req({ amount: "10000" })]) {
    const { scheme, signed } = stubScheme();
    const { fetchImpl } = fakeServer([bad], {});
    const t = new X402Transport({ scheme, policy: policy(), fetchImpl });
    const r = await t.get("/simple/price", { ids: "solana", vs_currencies: "usd" });
    assert.equal(r.status, 402);
    assert.equal(signed.length, 0, "nothing signed");
    assert.equal(t.ledger.spentMicro, 0n);
    assert.match(JSON.stringify(r.body), /x402 refused/);
  }
});

test("SC-021-03: the run stops paying at the call cap", async () => {
  const { scheme, signed } = stubScheme();
  const { fetchImpl } = fakeServer([req()], { ok: true });
  const t = new X402Transport({ scheme, policy: policy({ maxCalls: 2 }), fetchImpl });
  const statuses: number[] = [];
  for (const id of ["a", "b", "c"]) statuses.push((await t.get("/simple/price", { ids: id, vs_currencies: "usd" })).status);
  assert.deepEqual(statuses, [200, 200, 402]);
  assert.equal(signed.length, 2);
  assert.equal(t.ledger.spentMicro, 10_000n);
});

test("non-x402 endpoints use the keyed fallback, or are refused without one", async () => {
  const { scheme, signed } = stubScheme();
  const { fetchImpl, seen } = fakeServer([req()], {});
  const bare = new X402Transport({ scheme, policy: policy(), fetchImpl });
  assert.equal((await bare.get("/rwas/acme-corp")).status, 404);
  assert.equal(seen.length, 0);
  const DIR = join(import.meta.dirname, "..", "fixtures", "rwa");
  const hybrid = new X402Transport({ scheme, policy: policy(), fetchImpl, fallback: new FixtureTransport(DIR) });
  assert.equal((await hybrid.get("/rwas/acme-corp", { tokens: "true", tokenized_market_data: "true" })).status, 200);
  assert.equal(signed.length, 0);
  assert.ok(servedOverX402("/onchain/search/pools") && !servedOverX402("/onchain/networks/solana/tokens/x/info"));
});

test("SC-021-01: a paid observation shows the payment and an explorer link in the brief", async () => {
  const DIR = join(import.meta.dirname, "..", "fixtures", "rwa");
  const { scheme } = stubScheme();
  const prices = JSON.parse((await import("node:fs")).readFileSync(join(DIR, "prices-acme.json"), "utf8"));
  const { fetchImpl } = fakeServer([req()], prices);
  const t = new X402Transport({ scheme, policy: policy(), fetchImpl, fallback: new FixtureTransport(DIR, { retrievedAt: "2026-12-07T16:00:00Z" }) });
  const r = await equityPack(new CoinGeckoClient(t), new FixtureMintReader(DIR, true, "2026-12-07T16:00:00Z"), "acme-corp");
  const paid = r.pack.observations.filter((o) => o.source.payment);
  assert.ok(paid.length >= 3, "each wrapper price from the paid call carries the payment");
  assert.ok(paid.every((o) => o.source.payment!.transaction === TX));
  assert.ok(paid.every((o) => !o.derivation), "derived figures do not claim a payment of their own");
  assert.equal(t.ledger.calls, 1, "one paid call covers all wrappers");
  const md = renderEquity(r);
  assert.match(md, new RegExp(`paid 0\\.005000 USDC over x402 \\(\\[tx\\]\\(https://explorer\\.solana\\.com/tx/${TX}\\)\\)`));
});

test("SC-021-04: no key material appears in responses or ledger", async () => {
  const { scheme } = stubScheme();
  const { fetchImpl } = fakeServer([req()], { ok: true });
  const t = new X402Transport({ scheme, policy: policy(), fetchImpl });
  const r = await t.get("/simple/price", { ids: "solana", vs_currencies: "usd" });
  const dump = JSON.stringify({ r, ledger: t.ledger }, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
  assert.doesNotMatch(dump, /stub-signed-tx/, "the signed transaction is not recorded");
  assert.doesNotMatch(dump, /PAYMENT-SIGNATURE/i);
});

test("live terms: of CoinGecko's three options only Solana mainnet USDC is acceptable and gets signed", async () => {
  const live = JSON.parse((await import("node:fs")).readFileSync(join(import.meta.dirname, "..", "fixtures", "rwa-live", "x402-payment-required-onchain-tslax.json"), "utf8"));
  const verdicts = live.accepts.map((a: PaymentRequirements) => [a.network, refusal(a, policy(), fresh()) ?? "ok"]);
  assert.deepEqual(verdicts.map((v: string[]) => v[1] === "ok"), [false, true, false]);
  const { scheme, signed } = stubScheme();
  const { fetchImpl } = fakeServer(live.accepts, { data: {} });
  const t = new X402Transport({ scheme, policy: policy(), fetchImpl });
  const r = await t.get("/onchain/simple/networks/solana/token_price/XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", {});
  assert.equal(r.status, 200);
  assert.equal(signed.length, 1);
  assert.equal(signed[0]!.network, SOLANA_MAINNET);
  assert.equal(r.payment?.payTo, "8XhngTRitTcUJMiaDJ6azw8GRSiFPpwhnmV3HYQLHUpL");
});
