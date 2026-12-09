/**
 * Assemble (#106): a part docks only when its own answer came back; failed or unhired parts stay out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Stamped } from "../src/events.ts";
import { fold } from "../lib/client/flow.ts";
import { PARTS, SLOTS, assembly, dockState } from "../lib/client/assemble.ts";

const at = "2026-12-10T00:00:00.000Z";
const ev = (e: object, seq: number) => ({ ...e, seq, at }) as Stamped;
const started = ev({ type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "JUP" }, 1);
const hire = (role: string, seq: number) => ev({ type: "specialist.request", role, provider: `https://x/${role}` }, seq);
const answer = (role: string, status: number, seq: number) =>
  ev({ type: "specialist.response", role, provider: `https://x/${role}`, status, ms: 1000, inputTokens: 10, outputTokens: 20, costUsdc: "0.0001", receiptVerified: status === 200 }, seq);

test("status maps to dock state", () => {
  assert.equal(dockState("idle"), "home");
  assert.equal(dockState("busy"), "powering");
  assert.equal(dockState("done"), "docked");
  assert.equal(dockState("caught"), "docked");
  assert.equal(dockState("failed"), "out");
});

test("SC-044-01/02: a part docks on its own answer; a failed one stays out", () => {
  const events = [started, hire("market", 2), answer("market", 200, 3), hire("safety", 4), answer("safety", 502, 5), hire("liquidity", 6)];
  assert.deepEqual(assembly(fold(events, 2)).docked, []);
  const s = fold(events);
  const a = assembly(s);
  assert.deepEqual(a.docked, ["market"]);
  assert.deepEqual(a.out, ["safety"]);
  assert.equal(dockState(s.nodes.liquidity.status), "powering");
  assert.equal(dockState(s.nodes.composer.status), "home");
  assert.equal(a.complete, false);
});

test("SC-044-03: the robot is complete once the brief is delivered", () => {
  const done = ev({ type: "brief.delivered", format: "view", answers: 3, sentences: 9, figures: 7, receipts: 4 }, 9);
  assert.equal(assembly(fold([started, done])).complete, true);
});

test("every part has its own slot", () => {
  const keys = new Set(PARTS.map((p) => SLOTS[p].pos.join(",")));
  assert.equal(keys.size, PARTS.length);
});
