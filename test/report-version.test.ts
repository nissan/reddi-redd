// Report versions and refresh to latest (#117, REDD-049).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { addedSince, CURRENT_REPORT_VERSION, refreshPlan, REFRESH_REUSE_MS, reportVersionOf, versionLabel } from "../src/reportVersion.ts";
import { pickExamples } from "../lib/examples.ts";

test("SC-049-01: a stored brief's version is stored, or derived from what it holds", () => {
  const md = "# Due-diligence brief: X";
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: md, brief: null }), 1, "Markdown only (before #58)");
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: md, brief: { sections: [{}, {}] } }), 2, "readable brief, visuals from rules");
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: md, brief: { sections: [{ crossCheck: [] }] } }), 3, "cross-check (#99)");
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: md, brief: { sections: [{ crossCheck: [] }, { keyExposure: {} }] } }), 4, "key exposure (#111)");
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: md, brief: { sections: [] }, storedVersion: 7 }), 7, "a stored version wins");
  assert.equal(reportVersionOf({ mint: "rwa:tesla", briefMarkdown: md, brief: null }), null, "stock comparisons have no brief version");
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: null, brief: null }), null, "no brief, no version");
  assert.equal(versionLabel(CURRENT_REPORT_VERSION), `v${CURRENT_REPORT_VERSION}, latest`);
  assert.equal(versionLabel(1), "v1, older version");
  assert.equal(addedSince(CURRENT_REPORT_VERSION).length, 0);
  assert.equal(addedSince(1).length, CURRENT_REPORT_VERSION - 1);
});

test("SC-049-04: a refresh reuses a current brief instead of paying again", () => {
  const now = Date.UTC(2026, 11, 10, 3);
  const at = (h: number) => new Date(now - h * 3600_000).toISOString();
  const old = { id: "old", createdAt: at(48), mode: "live" as const, status: "done", version: 1 };
  const cur = (h: number, o = {}) => ({ id: "new", createdAt: at(h), mode: "live" as const, status: "done", version: CURRENT_REPORT_VERSION, ...o });
  assert.deepEqual(refreshPlan(old, cur(1), now), { reuse: "new" }, "a current paid brief from the last day answers the refresh");
  assert.deepEqual(refreshPlan(old, cur(REFRESH_REUSE_MS / 3600_000 + 1), now), { start: true }, "a day-old one does not");
  assert.deepEqual(refreshPlan(old, cur(1, { version: 2 }), now), { start: true }, "an older latest brief does not");
  assert.deepEqual(refreshPlan(old, cur(1, { mode: "fixture" }), now), { start: true }, "another mode does not");
  assert.deepEqual(refreshPlan(old, undefined, now), { start: true });
  assert.deepEqual(refreshPlan({ ...old, version: CURRENT_REPORT_VERSION }, undefined, now), { reuse: "old" }, "a current brief is its own refresh");
  assert.deepEqual(refreshPlan({ ...old, version: CURRENT_REPORT_VERSION, status: "failed" }, undefined, now), { start: true }, "a failed run is re-run");
  const synth = { ...old, mode: "fixture" as const };
  assert.deepEqual(refreshPlan(synth, cur(500, { mode: "fixture" }), now), { reuse: "new" }, "synthetic runs reuse any current brief");
});

test("SC-049-06: the gallery prefers latest-version briefs and upgrades an older pin", () => {
  const md = (name: string) => `# Due-diligence brief: ${name}\n\n## Summary\n\nFine [L1].\n\n## Market\n- Price $1 [M2].\n\n## Liquidity\n- Pool [L1].\n\n## Safety\n- None [S1].\n`;
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const row = (n: number, mint: string, version: number) => ({ id: id(n), createdAt: new Date(Date.UTC(2026, 11, n)).toISOString(), mode: "live" as const, status: "done" as const, query: mint, mint, briefMarkdown: md(mint), chargedUsdc: "0.002", reportVersion: version });
  const runs = [row(9, "A", 1), row(8, "B", CURRENT_REPORT_VERSION), row(5, "A", CURRENT_REPORT_VERSION), row(7, "C", 2)];
  const ex = pickExamples(runs, [id(9)], 3);
  assert.deepEqual(ex.map((e) => e.id), [id(5), id(8), id(7)], "pinned old A gives way to the current A; current briefs before older ones");
  assert.deepEqual(ex.map((e) => e.reportVersion), [CURRENT_REPORT_VERSION, CURRENT_REPORT_VERSION, 2]);
});

// lib/server/* imports "server-only", which resolves only under the react-server condition.
const script = `
  delete process.env.REDD_DATABASE_URL;
  delete process.env.REDD_PROVIDERS_ORIGIN;
  delete process.env.REDD_BUYER_KEYPAIR;
  const { store } = await import(${JSON.stringify(new URL("../lib/server/store.ts", import.meta.url).pathname)});
  const { admitRefresh, RunRefused } = await import(${JSON.stringify(new URL("../lib/server/runs.ts", import.meta.url).pathname)});
  const { CURRENT_REPORT_VERSION } = await import(${JSON.stringify(new URL("../src/reportVersion.ts", import.meta.url).pathname)});
  const s = store();
  const brief = { sections: [{ role: "market", findings: [] }] };
  const out = {};
  // An old synthetic brief (Markdown only) and an old paid one.
  await s.create({ id: "old-f", mode: "fixture", settlement: "none", query: "ACME (agent)", mint: "M1" });
  await s.finish("old-f", "done", "# Due-diligence brief: ACME", "0");
  await s.create({ id: "old-l", mode: "live", settlement: "solana-devnet", query: "JUP", mint: "M2" });
  await s.finish("old-l", "done", "# Due-diligence brief: JUP", "0.0015");
  await s.create({ id: "stock", mode: "live", settlement: "none", query: "Tesla", mint: "rwa:tesla" });
  await s.finish("stock", "done", "# Tesla", "0");
  out.oldVersion = (await s.get("old-f")).reportVersion;
  out.stockVersion = (await s.get("stock")).reportVersion;
  // SC-049-03: the refresh starts a new synthetic run for the same mint, linked to the old one.
  const r = await admitRefresh("old-f");
  out.started = "id" in r;
  const fresh = await s.get(r.id);
  out.fresh = { mint: fresh.mint, mode: fresh.mode, query: fresh.query };
  await s.finish(r.id, "done", "# Due-diligence brief: ACME", "0", undefined, brief, null, { refreshOf: "old-f" });
  const done = await s.get(r.id);
  out.done = { version: done.reportVersion, refreshOf: done.refreshOf, current: CURRENT_REPORT_VERSION };
  out.again = await admitRefresh("old-f");
  // SC-049-04: a current paid brief from today answers a paid refresh.
  await s.create({ id: "cur-l", mode: "live", settlement: "solana-devnet", query: "JUP", mint: "M2" });
  await s.finish("cur-l", "done", "# Due-diligence brief: JUP", "0.003", undefined, brief);
  out.paidReuse = await admitRefresh("old-l");
  // SC-049-05: once that one is a day old, the refresh is admitted under the usual guards (here: live runs not configured).
  (await s.get("cur-l")).createdAt = new Date(Date.now() - 25 * 3600_000).toISOString();
  try { await admitRefresh("old-l"); out.guard = "started"; } catch (e) { out.guard = e instanceof RunRefused ? e.status : String(e); }
  for (const id of ["stock", "nope"]) { try { await admitRefresh(id); out[id] = "started"; } catch (e) { out[id] = e.status; } }
  console.log(JSON.stringify(out));
`;

test("SC-049-03/04/05: refresh starts a linked run, reuses a current one, keeps the guards", () => {
  const r = spawnSync(process.execPath, ["--conditions", "react-server", "--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  assert.equal(out.oldVersion, 1);
  assert.equal(out.stockVersion, null);
  assert.equal(out.started, true);
  assert.deepEqual(out.fresh, { mint: "M1", mode: "fixture", query: "ACME (refresh)" });
  assert.deepEqual(out.done, { version: out.done.current, refreshOf: "old-f", current: out.done.current });
  assert.deepEqual(out.again, { reused: out.again.reused });
  assert.notEqual(out.again.reused, "old-f", "the second press goes to the new brief");
  assert.deepEqual(out.paidReuse, { reused: "cur-l" });
  assert.equal(out.guard, 503, "a new paid run still needs live runs configured, the lock and the daily cap");
  assert.equal(out.stock, 400);
  assert.equal(out.nope, 404);
});
