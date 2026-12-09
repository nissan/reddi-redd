// The brief drawn from the shared catalog (@redditech/reddi-ui, #74 UC-032 step 6, #75).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { dataModelOfBrief, validate, validateModel } from "@redditech/reddi-ui";
import { BriefView as PlainBrief, Surface } from "@redditech/reddi-ui/react";
import { signedReceipt } from "../src/receipts.ts";
import { buildView } from "../src/view.ts";
import type { Recording } from "../src/verify/recording.ts";
import { BRIEF_COMPONENTS as CONCIERGE_COMPONENTS, COMPONENTS } from "../src/a2ui/catalog.ts";

const rec = JSON.parse(readFileSync(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url), "utf8")) as Recording;
const payees = new Map(rec.providers.map((p) => [p.role, p.payee]));
const view = buildView(rec.brief, Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payees.get(c.role) ?? "")])));
const BRIEF = [{ id: "root", component: "DueDiligenceBrief", asset: { "@path": "/asset" } }];

test("SC-032-01: the recorded brief, built by src/view.ts, validates as catalog data and its model binds every figure", () => {
  const model = dataModelOfBrief(view);
  assert.ok(validate(BRIEF, model).ok);
  assert.deepEqual(validateModel(model), { ok: true });
});

test("SC-033-01: the page's brief drawn through the catalog is the same markup as the brief drawn directly", () => {
  const direct = renderToStaticMarkup(createElement(PlainBrief, { view }));
  const viaCatalog = renderToStaticMarkup(createElement(Surface, { components: BRIEF, model: dataModelOfBrief(view) }));
  assert.equal(viaCatalog, direct);
});

test("SC-033-03: catalog data that fails validation shows the plain brief with a note", () => {
  const html = renderToStaticMarkup(createElement(Surface, { components: [{ id: "root", component: "Chart" }], model: dataModelOfBrief(view), fallback: createElement(PlainBrief, { view }) }));
  assert.match(html, /could not be drawn from its components/);
  assert.match(html, /class="brief2"/, "the plain brief is still there");
});

test("the concierge is offered only components a brief's data can fill", () => {
  assert.ok(!CONCIERGE_COMPONENTS.includes("GapGauge") && !CONCIERGE_COMPONENTS.includes("WrapperComparisonTable"));
  assert.ok(CONCIERGE_COMPONENTS.includes("SentenceAudit") && CONCIERGE_COMPONENTS.includes("VerdictCard"));
  assert.deepEqual(Object.keys(COMPONENTS), CONCIERGE_COMPONENTS);
});
