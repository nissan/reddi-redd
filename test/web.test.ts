/** Flow view and replay pacing (issue #33): pure functions the web view folds events through. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule, totalMs } from "../lib/client/replay.ts";
import { fold, hop, endpointLabel, networkLabel } from "../lib/client/flow.ts";
import type { Stamped } from "../src/events.ts";

let seq = 0;
const at = (ms: number) => new Date(Date.UTC(2026, 11, 6) + ms).toISOString();
const ev = (ms: number, e: Record<string, unknown>): Stamped => ({ ...(e as object), seq: ++seq, at: at(ms) }) as Stamped;

test("replay slows real gaps by the chosen speed with a readable minimum", () => {
  const b = schedule([0, 100, 600], { speed: 0.2 });
  assert.deepEqual(b.map((x) => x.delayMs), [0, 800, 2500]);
  assert.equal(totalMs(b), 3300);
  assert.deepEqual(schedule([0, 100], { speed: 1 }).map((x) => x.delayMs), [0, 250]);
});

test("replay compresses long model waits and keeps the real duration", () => {
  const b = schedule([0, 42_000], { speed: 0.1 });
  assert.equal(b[1]!.delayMs, 2500);
  assert.equal(b[1]!.compressedFromMs, 42_000);
});

test("fold tracks a paid run: charges, receipts, budget and finish", () => {
  const events = [
    ev(0, { type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "JUP" }),
    ev(10, { type: "coingecko.call", role: "planner", endpoint: "/onchain/search/pools?query=JUP", status: 200, ms: 120 }),
    ev(20, { type: "budget.opened", budget: "HRSfZyHiHK2hRoC65ueCZVY28vwTDqTFa14Dbs12SyWT", signature: "sig", totalUsdc: "0.080000", currency: "USDC" }),
    ev(30, { type: "specialist.request", role: "market", provider: "p" }),
    ev(9000, { type: "specialist.response", role: "market", provider: "p", status: 200, ms: 8970, inputTokens: 900, outputTokens: 3000, costUsdc: "0.000345", receiptVerified: true }),
    ev(9010, { type: "findings.checked", role: "market", passed: 3, withheld: 0, reasons: [] }),
    ev(9100, { type: "specialist.request", role: "safety", provider: "p" }),
    ev(9200, { type: "specialist.response", role: "safety", provider: "p", status: 502, ms: 100, inputTokens: 0, outputTokens: 0, costUsdc: "0", receiptVerified: false, error: "upstream" }),
    ev(9300, { type: "budget.closed", signature: "sig2" }),
    ev(9400, { type: "run.finished", ok: true, totalChargedUsdc: "0.000345" }),
  ];
  const s = fold(events);
  assert.equal(s.coingeckoCalls, 1);
  assert.equal(s.chargedUsdc.toFixed(6), "0.000345");
  assert.equal(s.nodes.market.status, "done");
  assert.ok(s.nodes.market.lines.includes("receipt verified"));
  assert.equal(s.nodes.safety.status, "failed");
  assert.equal(s.nodes.solana.status, "done");
  assert.equal(s.finished?.ok, true);
  // A prefix shows the run mid-flight.
  assert.equal(fold(events, 4).nodes.market.status, "busy");
  assert.match(networkLabel(s), /Solana devnet/);
  assert.equal(hop(events[7]!)?.tone, "fail");
  assert.match(hop(events[4]!)!.label, /receipt verified/);
});

test("synthetic runs are labelled as nothing paid", () => {
  const s = fold([ev(0, { type: "run.started", mode: "fixture", settlement: "none", data: "coingecko-fixture", query: "ACME" })]);
  assert.match(networkLabel(s), /nothing paid/);
  assert.equal(endpointLabel("/onchain/networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN/pools"), "token/pools");
});
