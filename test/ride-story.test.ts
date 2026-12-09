/**
 * Ride the beam (#102 follow-up): every hop says what it is doing, from the run's own plan
 * and event, and each specialist has its own identity.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Stamped } from "../src/events.ts";
import { SPECIALIST, explain, fold } from "../lib/client/flow.ts";

const at = "2026-12-10T00:00:00.000Z";
const ev = (e: object, seq: number) => ({ ...e, seq, at }) as Stamped;
const started = ev({ type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "JUP" }, 1);
const plan = ev({ type: "plan.quoted", quoteUsdc: "0.002", decisions: [], steps: [
  { role: "market", reason: "price and volume" },
  { role: "liquidity", reason: "pool depth sample" },
  { role: "safety", reason: "authorities and holders" },
  { role: "safety_deep", reason: "top ten addresses hold 64.7% [S4]" },
  { role: "composer", reason: "compose and check the brief" },
] }, 2);

test("the plan's own reasons say what each specialist is hired for", () => {
  const s = fold([started, plan]);
  assert.equal(s.asks?.market, "price and volume");
  assert.match(s.asks?.safety ?? "", /authorities and holders, plus a deep pass because top ten addresses hold 64\.7%/);
  const hire = ev({ type: "specialist.request", role: "liquidity", provider: "https://x/liquidity" }, 3);
  const text = explain(hire, s)!;
  assert.match(text, /Liquidity specialist/);
  assert.match(text, /for pool depth sample/);
  assert.match(text, /pool depth/);
});

test("a paid answer states time, tokens, payment and receipt; a failure says not charged", () => {
  const s = fold([started, plan]);
  const ok = ev({ type: "specialist.response", role: "market", provider: "https://x/market", status: 200, ms: 4200, inputTokens: 900, outputTokens: 512, costUsdc: "0.000412", receiptVerified: true }, 4);
  assert.match(explain(ok, s)!, /Market specialist answered in 4\.2 s: 512 tokens, paid 0\.000412 USDC .* receipt verified/);
  const bad = ev({ type: "specialist.response", role: "safety", provider: "https://x/safety", status: 502, ms: 100, inputTokens: 0, outputTokens: 0, costUsdc: "0", receiptVerified: false }, 5);
  assert.match(explain(bad, s)!, /failed, so nothing is charged/);
});

test("data and chain hops name who the data is for and whether anything is paid", () => {
  const s = fold([started, plan]);
  const call = ev({ type: "coingecko.call", role: "safety", endpoint: "/onchain/networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN/info", status: 200, ms: 80 }, 6);
  assert.match(explain(call, s)!, /from the CoinGecko API for the Safety specialist's evidence pack\./);
  assert.match(explain(ev({ type: "mint.read", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", found: true, ms: 50 }, 7), s)!, /No payment/);
  assert.equal(explain(ev({ type: "findings.checked", role: "market", passed: 3, withheld: 0, reasons: [] }, 8), s), null);
});

test("each specialist has a distinct name and colour", () => {
  const roles = Object.values(SPECIALIST);
  assert.equal(new Set(roles.map((r) => r.colour)).size, roles.length);
  assert.equal(new Set(roles.map((r) => r.name)).size, roles.length);
});
