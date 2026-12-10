import test from "node:test";
import assert from "node:assert/strict";
import { createVizModeStore, dialArc, gaugeAngle, initialVizMode, poolLengths, ringDash, share, stagger } from "../lib/client/vizMode.ts";

// SC-052-01 / SC-052-05: default view and a stored pick.
test("3D by default on screen, 2D for reduced motion, a stored pick wins", () => {
  assert.equal(initialVizMode(null, false), "3d");
  assert.equal(initialVizMode(null, true), "2d");
  assert.equal(initialVizMode("2d", false), "2d");
  assert.equal(initialVizMode("3d", true), "3d");
  assert.equal(initialVizMode("sideways", false), "3d");
});

// SC-052-03: geometry follows the cited values with the same rule as the flat renderers.
test("pool lengths scale to the largest pool, at least 1%", () => {
  assert.deepEqual(poolLengths([200, 100, 0.5, null]), [100, 50, 1, 0]);
  assert.deepEqual(poolLengths([null, null]), [0, 0]);
});

test("shares clamp to 0..100 and ignore missing values", () => {
  assert.equal(share(64.7), 64.7);
  assert.equal(share(140), 100);
  assert.equal(share(-3), 0);
  assert.equal(share(null), 0);
  assert.equal(share(Number.NaN), 0);
});

test("ring dash covers the share of the circumference", () => {
  const { dash, gap, circumference } = ringDash(25, 10);
  assert.ok(Math.abs(circumference - 2 * Math.PI * 10) < 1e-9);
  assert.ok(Math.abs(dash - circumference / 4) < 1e-9);
  assert.ok(Math.abs(dash + gap - circumference) < 1e-9);
});

test("gauge needle sweeps 240 degrees across 0..100", () => {
  assert.equal(gaugeAngle(0), -120);
  assert.equal(gaugeAngle(50), 0);
  assert.equal(gaugeAngle(100), 120);
  assert.equal(gaugeAngle(null), -120);
});

test("dial arc uses the large-arc flag past 180 degrees", () => {
  assert.match(dialArc(50, 50, 40, -120, 120), / 0 1 1 /);
  assert.match(dialArc(50, 50, 40, -120, 0), / 0 0 1 /);
  assert.ok(dialArc(50, 50, 40, 0, 90).startsWith("M 50.00 10.00"));
});

test("stagger is capped", () => {
  assert.equal(stagger(0), 0);
  assert.equal(stagger(3), 210);
  assert.equal(stagger(40), 700);
});

// SC-058-01 / SC-058-02 (#149): one pick switches every subscribed visual; another tab's pick is followed.
test("one shared pick notifies every toggle, ignores junk and repeats", () => {
  const store = createVizModeStore("3d");
  const brief: string[] = [];
  const pq: string[] = [];
  store.subscribe((m) => brief.push(m));
  const off = store.subscribe((m) => pq.push(m));
  store.set("2d");
  assert.deepEqual([brief, pq], [["2d"], ["2d"]]);
  store.set("2d");
  store.follow("sideways");
  store.follow(null);
  assert.deepEqual(brief, ["2d"]);
  store.follow("3d");
  assert.equal(store.get(), "3d");
  assert.deepEqual(pq, ["2d", "3d"]);
  off();
  store.set("2d");
  assert.deepEqual(pq, ["2d", "3d"]);
  assert.deepEqual(brief, ["2d", "3d", "2d"]);
});
