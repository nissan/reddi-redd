/**
 * Report hand-off (#87): a finished run's stream ends with the Researcher handing the
 * composed brief UI to the browser, counted from the view actually served.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { deliveredEvent } from "../src/delivery.ts";
import { buildView } from "../src/view.ts";
import { deliveredContents, deliveredSentence as describe, fold, hop, networkLabel } from "../lib/client/flow.ts";
import { schedule } from "../lib/client/replay.ts";
import type { Stamped } from "../src/events.ts";
import type { Brief } from "../src/brief.ts";
import jup from "../fixtures/runs/2026-12-06-jup-devnet.json" with { type: "json" };

const view = buildView((jup as unknown as { brief: Brief }).brief);
let seq = 0;
const at = (ms: number) => new Date(Date.UTC(2026, 11, 9) + ms).toISOString();
const ev = (ms: number, e: Record<string, unknown>): Stamped => ({ ...(e as object), seq: ++seq, at: at(ms) }) as Stamped;

function run(ok: boolean): Stamped[] {
  seq = 0;
  return [
    ev(0, { type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "JUP" }),
    ev(40, { type: "specialist.request", role: "market", provider: "p" }),
    ev(90, { type: "specialist.response", role: "market", provider: "p", status: 200, inputTokens: 1, outputTokens: 2, costUsdc: "0.000400", receiptVerified: true, ms: 50 }),
    ev(120, { type: "run.finished", ok, ...(ok ? {} : { error: "boom" }), totalChargedUsdc: "0.000400" }),
  ];
}

test("SC-039-01: a finished run ends with a Researcher → browser hop naming what the brief UI holds", () => {
  const events = run(true);
  const d = deliveredEvent(events, view, true)!;
  assert.equal(d.type, "brief.delivered");
  assert.equal(d.seq, 5, "follows the last stored event");
  assert.ok(Date.parse(d.at) > Date.parse(events.at(-1)!.at));
  assert.equal(d.answers, view.answers.length);
  assert.equal(d.figures, Object.keys(view.observations).length);
  assert.ok(d.answers > 0 && d.figures > 0 && d.sentences > 0, "counts come from the real JUP view");

  const h = hop(d)!;
  assert.deepEqual([h.from, h.to, h.tone], ["hub", "browser", "ok"]);
  assert.equal(h.label, "composed brief UI → your browser");
  assert.equal(deliveredContents(d), `${d.answers} answers · ${d.sentences} checked sentences · ${d.figures} cited figures`);
  assert.equal(describe(d), `Researcher composed the brief UI from the reddi-ui catalog (${deliveredContents(d)}) and sent it to your browser: report ready`);

  const all = [...events, d];
  const s = fold(all);
  assert.equal(s.nodes.browser.status, "done");
  assert.equal(s.nodes.browser.lines[0], "report ready");
  assert.equal(s.nodes.hub.lines[0], "brief UI composed");
  assert.deepEqual(s.delivered, { answers: d.answers, sentences: d.sentences, figures: d.figures, format: "view" });
});

test("SC-039-03: no hand-off for a failed run, a run without a brief, or twice", () => {
  assert.equal(deliveredEvent(run(false), view, true), null);
  assert.equal(deliveredEvent(run(true), null, false), null);
  const once = run(true);
  once.push(deliveredEvent(once, view, true)!);
  assert.equal(deliveredEvent(once, view, true), null);
  const failed = fold(run(false));
  assert.equal(failed.delivered, undefined);
  assert.equal(failed.nodes.browser.status, "idle");
  assert.deepEqual(failed.nodes.browser.lines, ["no brief sent"]);
  // Still running: nothing yet.
  assert.equal(deliveredEvent(run(true).slice(0, 3), view, true), null);
});

test("a stored Markdown-only brief is still handed over, without counts", () => {
  const d = deliveredEvent(run(true), null, true)!;
  assert.equal(hop(d)!.label, "composed brief → your browser");
  assert.equal(describe(d), "Researcher composed the brief and sent it to your browser: report ready");
  assert.deepEqual(fold([...run(true), d]).nodes.browser.lines, ["report ready"]);
});

test("SC-039-04: the replay paces the hand-off as its own beat, so the message waits for it", () => {
  const events = run(true);
  const all = [...events, deliveredEvent(events, view, true)!];
  const beats = schedule(all.map((e) => Date.parse(e.at)), { speed: 0.2 });
  assert.equal(beats.length, all.length);
  assert.ok(beats.at(-1)!.delayMs >= 800, "shown for at least the replay minimum");
  assert.equal(fold(all, all.length - 1).delivered, undefined, "before the last beat there is no Report ready");
});

// lib/server/store.ts imports "server-only", which resolves only under the react-server condition.
const routeScript = `
  delete process.env.REDD_DATABASE_URL;
  const { store } = await import(${JSON.stringify(new URL("../lib/server/store.ts", import.meta.url).pathname)});
  const { GET } = await import(${JSON.stringify(new URL("../app/api/runs/[id]/route.ts", import.meta.url).pathname)});
  const id = "00000000-0000-4000-8000-000000000087";
  const s = store();
  await s.create({ id, mode: "fixture", settlement: "none", query: "ACME", mint: null });
  const t = (ms) => new Date(Date.UTC(2026, 11, 9) + ms).toISOString();
  await s.append(id, { type: "run.started", mode: "fixture", settlement: "none", data: "coingecko-fixture", query: "ACME", seq: 1, at: t(0) });
  await s.append(id, { type: "run.finished", ok: true, totalChargedUsdc: "0", seq: 2, at: t(10) });
  const get = async (after) => (await (await GET(new Request("http://x/api/runs/" + id + "?after=" + after), { params: Promise.resolve({ id }) })).json());
  const running = await get(0);
  await s.finish(id, "done", "# ACME brief", "0");
  const done = await get(0);
  const tail = await get(2);
  const past = await get(3);
  console.log(JSON.stringify({ running: running.events.map((e) => e.type), done: done.events.map((e) => e.type), tail: tail.events.map((e) => [e.type, e.seq]), past: past.events.length }));
`;

test("SC-039-01: the runs API appends the hand-off only once the run is finished, and honours ?after=", () => {
  const r = spawnSync(process.execPath, ["--conditions", "react-server", "--import", "tsx", "--input-type=module", "-e", routeScript], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  assert.deepEqual(out.running, ["run.started", "run.finished"], "no hand-off while the store still says running");
  assert.deepEqual(out.done, ["run.started", "run.finished", "brief.delivered"]);
  assert.deepEqual(out.tail, [["brief.delivered", 3]], "a poll after the finish event still receives the hand-off");
  assert.equal(out.past, 0, "not sent again");
});

test("the network label never guesses a fixture before run.started", () => {
  const events = run(true);
  assert.match(networkLabel(fold([])), /Waiting/);
  assert.doesNotMatch(networkLabel(fold(events, 0)), /synthetic|live|paid/i);
  assert.match(networkLabel(fold(events)), /Solana devnet/);
  assert.match(networkLabel(fold([ev(0, { type: "run.started", mode: "fixture", settlement: "none", data: "coingecko-fixture", query: "ACME" })])), /synthetic/);
});
