/** Issue #146 (REDD-057): the model behind the post-quantum visuals. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { dayLabel, forgeLabel, linkState, pips, timeline, tiles } from "../src/pqViz.ts";
import { NETWORK_MILESTONES } from "../src/postQuantumText.ts";
import { runBrief } from "../src/run.ts";
import { DEVNET_FLOOR } from "../src/tariff.ts";
import { FixtureSources } from "../src/verify/sources.ts";
import { keyExposureView, type KeyExposureView } from "../src/view.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const XC = join(import.meta.dirname, "..", "fixtures", "crosscheck");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;

async function view(): Promise<KeyExposureView> {
  const c = new CoinGeckoClient(new FixtureTransport(DIR));
  const r = await resolve(c, MINTS.acme_protocol_listed!);
  if (r.kind !== "candidates") throw new Error("expected candidates");
  const b = await runBrief(c, await confirm(c, r.candidates[0]!, "mint"), { rates: DEVNET_FLOOR, budgetMicro: 1_000_000, sources: new FixtureSources(XC) });
  return keyExposureView(b)!;
}

test("SC-057-02: pips equal the cited number, capped at 10 with +n, and none for no path or unknown", () => {
  assert.deepEqual(pips(1), { shown: 1, more: 0 });
  assert.deepEqual(pips(3), { shown: 3, more: 0 });
  assert.deepEqual(pips(14), { shown: 10, more: 4 });
  assert.deepEqual(pips("none"), { shown: 0, more: 0 });
  assert.deepEqual(pips(null), { shown: 0, more: 0 });
  assert.deepEqual(pips(0), { shown: 0, more: 0 });
  assert.equal(forgeLabel(1), "1 signature");
  assert.equal(forgeLabel(3), "3 signatures");
  assert.equal(forgeLabel("none"), "no Ed25519 path");
  assert.equal(forgeLabel(null), "not determined");
  assert.deepEqual([linkState(2), linkState("none"), linkState(null)], ["live", "cut", "unknown"]);
});

test("SC-057-01: the view carries each control's exact forge value and kind for the key map", async () => {
  const v = await view();
  assert.ok(v.rows.length > 0);
  for (const r of v.rows) {
    assert.ok(typeof r.kindKey === "string" && r.kindKey.length > 0);
    assert.equal(forgeLabel(r.forgeN) === r.forge || r.forge === forgeLabel(r.forgeN), true, `row ${r.label} text matches its value`);
    if (r.memberCount !== undefined) assert.ok(r.memberCount > 0);
  }
  const t = tiles(v);
  assert.equal(t.length, 3);
  assert.equal(t[0]!.value, v.minForgedN);
  assert.equal(t[1]!.value, v.exposedKeys);
  assert.equal(t[2]!.value, v.minForgedProgramsN);
});

test("SC-057-03: the timeline is dated, ordered, sourced and includes this report's date", async () => {
  const v = await view();
  const items = timeline(v);
  for (const m of NETWORK_MILESTONES) assert.ok(items.some((i) => i.date === m.date && i.kind === "network" && i.url === v.network.url));
  assert.ok(items.some((i) => i.kind === "run"), "the run date is placed");
  const dates = items.map((i) => Date.parse(i.date));
  assert.deepEqual(dates, [...dates].sort((a, b) => a - b));
  assert.equal(items[0]!.pos, 0);
  assert.equal(items.at(-1)!.pos, 100);
  const withPlan = timeline({ ...v, teamPlan: { team: "Circle (USDC issuer)", status: "published", summary: "", published: "2026-12-04", url: "https://example.com" } });
  assert.ok(withPlan.some((i) => i.kind === "issuer" && i.date === "2026-12-04"));
  assert.equal(dayLabel("2027-03-31"), "31 Mar 2027");
});

test("SC-057-04: the 2D toggle, reduced motion and print rules are in place", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "app", "globals.css"), "utf8");
  const pq = css.slice(css.indexOf("/* Post-quantum exposure visuals"));
  assert.match(pq, /@media \(prefers-reduced-motion: reduce\)[^}]*animation: none/);
  assert.match(pq, /@media print \{[\s\S]*transform: none !important/);
  // #149: the toggle is the shared VizToggle, hidden in print by motion.css.
  const motion = readFileSync(join(import.meta.dirname, "..", "app", "motion.css"), "utf8");
  assert.match(motion, /@media print \{[\s\S]*\.viz-tabs[^{]*\{ display: none !important; \}/);
  // Animations settle within 1.2 s: the longest is 0.6 s plus at most 0.6 s of stagger.
  const durations = [...pq.matchAll(/animation: pq-[a-z]+ \.(\d+)s/g)].map((m) => Number(`0.${m[1]}`));
  assert.ok(durations.length > 0 && Math.max(...durations) <= 0.6);
  const src = readFileSync(join(import.meta.dirname, "..", "components", "PqVisuals.tsx"), "utf8");
  assert.match(src, /Math\.min\(i \* 60, 600\)/);
  assert.match(src, /useVizMode\(\)/);
  assert.match(src, /<VizToggle /);
  const toggle = readFileSync(join(import.meta.dirname, "..", "components", "VizToggle.tsx"), "utf8");
  assert.match(toggle, /VIZ_MODE_KEY/);
  assert.match(toggle, /Traditional \(2D\)/);
});

test("SC-057-05: depth never changes a card's size: no perspective, rotation or scale in the 3D layers", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "app", "globals.css"), "utf8");
  // Entrance keyframes may scale a pip in from nothing; every settled rule must not.
  const pq = css.slice(css.indexOf("/* Post-quantum exposure visuals")).split("\n").filter((l) => !l.startsWith("@keyframes")).join("\n");
  assert.doesNotMatch(pq, /perspective|rotate[XYZ]?\(|scale\((?!X)|translateZ/);
});
