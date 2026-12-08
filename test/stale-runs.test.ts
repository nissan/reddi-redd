// SC-028-06 (#59): a run the host killed is closed as failed instead of showing as running forever,
// and the in-progress lock covers the whole 800 s function window.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// lib/server/store.ts imports "server-only", which resolves only under the react-server condition.
const script = `
  delete process.env.REDD_DATABASE_URL;
  const { store, LOCK_MINUTES, STALE_MINUTES, STALE_ERROR } = await import(${JSON.stringify(new URL("../lib/server/store.ts", import.meta.url).pathname)});
  const s = store();
  const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
  await s.create({ id: "fresh", mode: "live", settlement: "solana-devnet", query: "A", mint: null });
  await s.create({ id: "long", mode: "live", settlement: "solana-devnet", query: "B", mint: null });
  await s.create({ id: "dead", mode: "live", settlement: "solana-devnet", query: "C", mint: null });
  await s.create({ id: "demo", mode: "fixture", settlement: "none", query: "D", mint: null });
  (await s.get("long")).createdAt = ago(LOCK_MINUTES - 1);
  (await s.get("dead")).createdAt = ago(STALE_MINUTES + 1);
  (await s.get("demo")).createdAt = ago(STALE_MINUTES + 1);
  await s.append("dead", { type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "C", seq: 1, at: ago(16) });
  const expired = await s.expireStale();
  const again = await s.expireStale();
  (await s.get("fresh")).status = "done";
  const lock = await s.running();
  const ev = await s.events("dead", 0);
  console.log(JSON.stringify({ expired, again, lock: lock?.id, dead: (await s.get("dead")).status, demo: (await s.get("demo")).status, last: ev.at(-1), STALE_ERROR }));
`;

test("SC-028-06: a killed run is closed as failed once, and the lock spans a long run", () => {
  const r = spawnSync(process.execPath, ["--conditions", "react-server", "--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  assert.deepEqual(out.expired, ["dead"]);
  assert.deepEqual(out.again, []);
  assert.equal(out.dead, "failed");
  assert.equal(out.demo, "running", "synthetic runs are not touched");
  assert.equal(out.lock, "long", "a 13-minute-old live run still holds the lock");
  assert.equal(out.last.type, "run.finished");
  assert.equal(out.last.ok, false);
  assert.equal(out.last.seq, 2);
  assert.equal(out.last.error, out.STALE_ERROR);
});

test("SC-028-06: run routes may live 800 s, inside the stale window", () => {
  for (const route of ["runs", "brief", "mcp"]) {
    const src = readFileSync(new URL(`../app/api/${route}/route.ts`, import.meta.url), "utf8");
    assert.match(src, /export const maxDuration = 800;/, route);
  }
  const store = readFileSync(new URL("../lib/server/store.ts", import.meta.url), "utf8");
  const lock = Number(/LOCK_MINUTES = (\d+)/.exec(store)![1]);
  const stale = Number(/STALE_MINUTES = (\d+)/.exec(store)![1]);
  assert.ok(lock * 60 > 800 && stale > lock);
});
