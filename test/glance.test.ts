/** Brief visuals composed by an A2UI step (#89, REDD-040). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { buildView, type BriefView } from "../src/view.ts";
import type { Recording } from "../src/verify/recording.ts";
import { checkGlance, ruleGlance, PLAIN_BRIEF } from "../src/a2ui/glance.ts";

const rec = JSON.parse(readFileSync(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url), "utf8")) as Recording;
const view = buildView(rec.brief);
const byId = (cs: { id: string }[]) => new Map(cs.map((c) => [c.id, c as Record<string, unknown>]));

test("SC-040-01: the recorded JUP brief gets market tiles, pool bars and holders before In short, and safety checks in its section", () => {
  const cs = ruleGlance(view);
  const checked = checkGlance(cs, view);
  assert.ok(checked.ok, JSON.stringify(!checked.ok && checked.reasons));
  const m = byId(cs);
  const root = m.get("root")!;
  assert.equal(root.component, "DueDiligenceBrief");
  assert.deepEqual(root.glance, ["g_market", "g_pools", "g_holders"]);
  assert.deepEqual(root.visuals, { market: ["v_market"], liquidity: ["v_pools"], safety: ["v_auth", "v_score"] });
  assert.equal(m.get("g_pools")!.component, "PoolBars");
  assert.deepEqual(m.get("g_pools")!.total, { "@path": "/observations/L24" });
  assert.deepEqual(m.get("v_auth")!.items, [{ "@path": "/observations/S1" }, { "@path": "/observations/S2" }]);
  assert.deepEqual(m.get("v_score")!.score, { "@path": "/observations/S5" });
  assert.deepEqual(m.get("g_holders"), { id: "g_holders", component: "HolderConcentration", top10: { "@path": "/observations/S4" }, largest: { "@path": "/observations/S6" }, holders: { "@path": "/observations/S3" } });
});

test("SC-040-04: a brief missing pools, holders and a score lays out only what it has, and stays valid", () => {
  const keep = new Set(["price", "market_cap", "volume_24h", "price_change_24h", "mint_authority"]);
  const thin: BriefView = { ...view, observations: Object.fromEntries(Object.entries(view.observations).filter(([, o]) => keep.has(o.metric))) };
  const cs = ruleGlance(thin);
  const root = byId(cs).get("root")!;
  assert.deepEqual(root.glance, ["g_market"]);
  assert.deepEqual(root.visuals, { safety: ["v_auth"] });
  assert.ok(checkGlance(cs, thin).ok);
  const bare: BriefView = { ...view, observations: {} };
  assert.deepEqual(ruleGlance(bare), PLAIN_BRIEF.map((c) => ({ ...c })), "no data, no slots: the standard brief");
});

test("SC-040-02: a composed layout is rejected for an unsupported figure, a missing observation, a non-visual or a wrong root", () => {
  const base = ruleGlance(view);
  const withText = (text: string) => base.map((c) => (c.id === "root" ? { ...c, glance: ["note", ...((c as { glance: string[] }).glance)] } : c)).concat([{ id: "note", component: "Text", text } as never]);
  const prose = checkGlance(withText("Top holders own 99.9% of supply [S4]."), view);
  assert.equal(prose.ok, false);
  assert.ok(checkGlance(withText("Top ten holders own 64.7% of supply [S4]."), view).ok, "a cited, matching figure passes");
  const missing = base.map((c) => (c.id === "v_score" ? { ...c, score: { "@path": "/observations/Z9" } } : c));
  assert.equal(checkGlance(missing, view).ok, false);
  const literal = base.map((c) => (c.id === "v_score" ? { ...c, score: "89.6" } : c));
  assert.equal(checkGlance(literal, view).ok, false);
  const pay = base.map((c) => (c.id === "root" ? { ...c, glance: [...(c as { glance: string[] }).glance, "pay"] } : c)).concat([{ id: "pay", component: "PaymentSteps", payments: { "@path": "/payments" } } as never]);
  const r = checkGlance(pay, view);
  assert.equal(r.ok, false);
  assert.match(JSON.stringify(!r.ok && r.reasons), /not a visual/);
  const wrongRoot = [{ id: "root", component: "Column", children: ["g"] }, { id: "g", component: "FigureTiles", items: [{ "@path": "/observations/M2" }] }];
  assert.equal(checkGlance(wrongRoot, view).ok, false);
});

// lib/server/store.ts imports "server-only", which resolves only under the react-server condition.
const replayScript = `
  delete process.env.REDD_DATABASE_URL;
  delete process.env.OPENROUTER_API_KEY;
  const { readFileSync } = await import("node:fs");
  const { store } = await import(${JSON.stringify(new URL("../lib/server/store.ts", import.meta.url).pathname)});
  const { GET } = await import(${JSON.stringify(new URL("../app/api/runs/[id]/route.ts", import.meta.url).pathname)});
  const rec = JSON.parse(readFileSync(${JSON.stringify(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url).pathname)}, "utf8"));
  const s = store();
  const get = async (id) => (await (await GET(new Request("http://x/api/runs/" + id), { params: Promise.resolve({ id }) })).json()).run.glance;
  const stored = { source: "model", model: "test/model:free", components: [{ id: "root", component: "DueDiligenceBrief", asset: { "@path": "/asset" }, glance: ["t"] }, { id: "t", component: "FigureTiles", items: [{ "@path": "/observations/M2" }] }] };
  const a = "00000000-0000-4000-8000-000000000089";
  await s.create({ id: a, mode: "fixture", settlement: "none", query: "JUP", mint: null });
  await s.finish(a, "done", "# JUP", "0", undefined, rec.brief, stored);
  const b = "00000000-0000-4000-8000-000000000090";
  await s.create({ id: b, mode: "fixture", settlement: "none", query: "JUP", mint: null });
  await s.finish(b, "done", "# JUP", "0", undefined, rec.brief);
  const before = await get(b);
  await s.setGlance(b, stored);
  const after = await get(b);
  const c = "00000000-0000-4000-8000-000000000091";
  await s.create({ id: c, mode: "fixture", settlement: "none", query: "JUP", mint: null });
  await s.finish(c, "failed", null, "0");
  await s.setGlance(c, stored);
  console.log(JSON.stringify({ a: await get(a), b: before.source, bPending: before.pending === true, bAfter: after.source, c: (await s.get(c)).glance ?? null }));
`;

test("SC-040-03: a finished run serves its stored layout unchanged; a just-finished run shows rules marked pending until the model's layout is stored", () => {
  const r = spawnSync(process.execPath, ["--conditions", "react-server", "--import", "tsx", "--input-type=module", "-e", replayScript], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  assert.equal(out.a.source, "model");
  assert.equal(out.a.model, "test/model:free");
  assert.deepEqual(out.a.components[0].glance, ["t"]);
  assert.equal(out.b, "rules");
  assert.equal(out.bPending, true);
  assert.equal(out.bAfter, "model");
  assert.equal(out.c, null, "a failed run without a brief never gets visuals");
});

test("SC-049-06 (#117): a number written into a non-Text field fails the check, so the page never drops every visual", async () => {
  const { validate, dataModelOfBrief } = await import("@redditech/reddi-ui");
  const root = { id: "root", component: "DueDiligenceBrief", asset: { "@path": "/asset" }, visuals: { market: ["hero"] } };
  const hero = (status: string) => [root, { id: "hero", component: "ResultHero", figure: { "@path": "/observations/M2" }, label: "Price", status }];
  const bad = checkGlance(hero("24h change -1.92%"), view);
  assert.equal(bad.ok, false);
  assert.match(bad.ok ? "" : bad.reasons.join(" "), /hero\.status: states a number outside a citation/);
  // Whatever passes here also passes the strict check the page renders with.
  const good = hero("price from CoinGecko");
  assert.ok(checkGlance(good, view).ok);
  assert.ok(validate(good, dataModelOfBrief(view)).ok);
  assert.ok(validate(ruleGlance(view), dataModelOfBrief(view)).ok, "the rule layout passes the page's check");
});
