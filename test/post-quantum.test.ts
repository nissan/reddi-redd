/** Issue #142 (REDD-055): post-quantum exposure is its own headed section of every Safety report. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderMarkdown, type Brief } from "../src/brief.ts";
import { citedIds } from "../src/claims.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { POST_QUANTUM_ROLE, POST_QUANTUM_TITLE } from "../src/postQuantum.ts";
import { reportVersionOf } from "../src/reportVersion.ts";
import { fixtureSpecialists, runBrief, type Specialists } from "../src/run.ts";
import { DEVNET_FLOOR } from "../src/tariff.ts";
import { FixtureSources, type IndependentSources } from "../src/verify/sources.ts";
import { buildView } from "../src/view.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const XC = join(import.meta.dirname, "..", "fixtures", "crosscheck");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;
const LISTED = MINTS.acme_protocol_listed!;
const client = () => new CoinGeckoClient(new FixtureTransport(DIR));

async function run(sources?: IndependentSources, specialists?: Specialists): Promise<Brief> {
  const c = client();
  const r = await resolve(c, LISTED);
  if (r.kind !== "candidates") throw new Error("expected candidates");
  const asset = await confirm(c, r.candidates[0]!, "mint");
  return runBrief(client(), asset, { rates: DEVNET_FLOOR, budgetMicro: 1_000_000, ...(sources ? { sources } : {}), ...(specialists ? { specialists } : {}) });
}

const metricOf = (b: Brief) => new Map(b.packs.flatMap((p) => p.observations).map((o) => [o.id, o.metric] as const));
const pqMetric = /^(control_|pq_|multisig_threshold$|team_pq_plan$|team_channels$|cg_pq_)/;
const citesPq = (b: Brief, text: string) => citedIds(text).some((id) => pqMetric.test(metricOf(b).get(id) ?? ""));

test("SC-055-01a: every Safety report has a Post-quantum exposure section right after Safety, framed as an indicator", async () => {
  for (const b of [await run(), await run(new FixtureSources(XC))]) {
    const roles = b.sections.map((s) => s.role);
    assert.equal(roles[roles.indexOf("safety") + 1], POST_QUANTUM_ROLE);
    const pq = b.sections.find((s) => s.role === POST_QUANTUM_ROLE)!;
    const passed = pq.findings.filter((f) => f.status === "ok");
    assert.ok(passed.length > 0, "at least one finding passes the claim checker");
    for (const f of passed) assert.ok(citedIds(f.text).length > 0, `cites evidence: ${f.text}`);
    const md = renderMarkdown(b);
    assert.match(md, /\n## Post-quantum exposure\n\n_An exposure indicator: .*Not a prediction/);
    assert.doesNotMatch(md, /is quantum-safe|are quantum-safe/i);
    assert.equal(buildView(b).sections.find((s) => s.role === POST_QUANTUM_ROLE)!.title, POST_QUANTUM_TITLE);
  }
});

test("SC-055-03: without a Solana RPC source the section says not determined, never absent", async () => {
  const b = await run();
  const pq = b.sections.find((s) => s.role === POST_QUANTUM_ROLE)!;
  assert.equal(pq.findings.length, 1);
  assert.match(pq.findings[0]!.text, /not determined, not absent/);
  assert.equal(pq.findings[0]!.status, "ok");
  assert.doesNotMatch(renderMarkdown(b), /### Control keys behind it/);
});

test("SC-055-01b: with the trace, key-exposure findings sit under the new heading and the key detail follows them", async () => {
  const b = await run(new FixtureSources(XC));
  const safety = b.sections.find((s) => s.role === "safety")!;
  const pq = b.sections.find((s) => s.role === POST_QUANTUM_ROLE)!;
  assert.ok(safety.keyExposure, "the structured trace stays on Safety for the panel");
  assert.ok(safety.findings.every((f) => !citesPq(b, f.text)), "no key-exposure finding is left under Safety");
  assert.ok(pq.findings.some((f) => f.status === "ok" && citesPq(b, f.text)));
  const md = renderMarkdown(b);
  assert.ok(md.indexOf("## Post-quantum exposure") < md.indexOf("### Control keys behind it"));
  assert.doesNotMatch(md, /## Control keys and post-quantum exposure/, "the old heading is not repeated");
});

test("SC-055-02: a Safety specialist that writes no passing key-exposure finding still gets a filled section", async () => {
  const silent: Specialists = { ...fixtureSpecialists, safety: async (p) => (await fixtureSpecialists.safety(p)).filter((f) => !/Ed25519|post-quantum|control/i.test(f.text)) };
  const b = await run(new FixtureSources(XC), silent);
  const pq = b.sections.find((s) => s.role === POST_QUANTUM_ROLE)!;
  assert.ok(pq.findings.some((f) => f.status === "ok" && citesPq(b, f.text)), "the Researcher's rule-based findings fill it");
});

test("SC-055-04: a stored brief with the section is report version 6; one without stays older", () => {
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: "x", brief: { sections: [{ role: "safety", keyExposure: {} }, { role: POST_QUANTUM_ROLE }] } }), 6);
  assert.equal(reportVersionOf({ mint: "m", briefMarkdown: "x", brief: { sections: [{ role: "safety", keyExposure: {} }] } }), 4);
});

test("SC-055-01c: the run page's key panel carries the section title and the framing line", async () => {
  const React = await import("react");
  const { createElement } = React;
  // The test runner compiles JSX in classic mode; Next uses the automatic runtime.
  (globalThis as { React?: unknown }).React = React;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { KeyExposurePanel } = await import("../components/KeyExposurePanel.tsx");
  const { keyExposureView } = await import("../src/view.ts");
  const data = keyExposureView(await run(new FixtureSources(XC)))!;
  const html = renderToStaticMarkup(createElement(KeyExposurePanel, { data }));
  assert.match(html, /Post-quantum exposure: the control keys behind it/);
  assert.match(html, /An exposure indicator: .*Not a prediction/);
});

test("SC-055-05: the Safety prompt asks for plain words, not the evidence contract's coverage terms", () => {
  for (const net of ["devnet", "mainnet"]) {
    const cfg = readFileSync(join(import.meta.dirname, "..", "providers", "config", `safety.${net}.json`), "utf8");
    assert.match(cfg, /never use the words coverage, null or missing/);
  }
});
