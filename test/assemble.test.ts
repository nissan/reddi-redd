/**
 * Assemble (#106): a part docks only when its own answer came back; failed or unhired parts stay out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Stamped } from "../src/events.ts";
import { fold } from "../lib/client/flow.ts";
import { HANDOFF_MS, PARTS, PART_LABEL, assembly, clipFor, dockState, handoffDue, nextClip } from "../lib/client/assemble.ts";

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

test("every part has its own body part", () => {
  assert.equal(new Set(PARTS.map((p) => PART_LABEL[p])).size, PARTS.length);
});

test("SC-044-04: the clip follows the run: core while working, assemble once all answered, hero on delivery", () => {
  assert.equal(clipFor(fold([started])), "core");
  assert.equal(clipFor(fold([started, hire("market", 2)])), "core");
  assert.equal(clipFor(fold([started, hire("market", 2), answer("market", 200, 3), hire("safety", 4)])), "core");
  assert.equal(clipFor(fold([started, hire("market", 2), answer("market", 200, 3), hire("safety", 4), answer("safety", 200, 5)])), "assemble");
  // every hired specialist failed: nothing docks, so no assembly until the run finishes
  assert.equal(clipFor(fold([started, hire("market", 2), answer("market", 502, 3)])), "core");
  const done = ev({ type: "brief.delivered", format: "view", answers: 3, sentences: 9, figures: 7, receipts: 4 }, 9);
  assert.equal(clipFor(fold([started, hire("market", 2), answer("market", 200, 3), done])), "hero");
});

test("SC-044-04: with a plan, the assembly waits for every planned specialist", () => {
  const plan = ev({ type: "plan.quoted", quoteUsdc: "0.002", decisions: [], steps: [{ role: "market", reason: "price" }, { role: "safety", reason: "authorities" }] }, 2);
  assert.equal(clipFor(fold([started, plan, hire("market", 3), answer("market", 200, 4)])), "core");
  assert.equal(clipFor(fold([started, plan, hire("market", 3), answer("market", 200, 4), hire("safety", 5), answer("safety", 200, 6)])), "assemble");
});

test("the clip never goes back, never skips the assembly, and lets it finish", () => {
  assert.equal(nextClip("assemble", "core", false), "assemble");
  assert.equal(nextClip("core", "hero", false), "assemble");
  assert.equal(nextClip("assemble", "hero", false), "assemble");
  assert.equal(nextClip("assemble", "hero", true), "hero");
  assert.equal(nextClip("hero", "hero", true), "hero");
});

test("SC-051-01/02: Ride + Assemble hands off only once the brief reaches the browser", () => {
  const done = ev({ type: "brief.delivered", format: "view", answers: 3, sentences: 9, figures: 7, receipts: 4 }, 9);
  const events = [started, hire("market", 2), answer("market", 200, 3), done];
  assert.equal(handoffDue(fold(events, 1)), false, "ride while the run starts");
  assert.equal(handoffDue(fold(events, 3)), false, "ride while specialists answer");
  assert.equal(handoffDue(fold(events)), true, "hand off when the brief lands");
  assert.ok(HANDOFF_MS >= 500 && HANDOFF_MS <= 2500, "the ride gets a moment to settle on the browser, not a long wait");
});
