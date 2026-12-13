// Ask the brief (#82): catalog validation, the prose rule, rule answers and the A2UI messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { signedReceipt } from "../src/receipts.ts";
import { buildView } from "../src/view.ts";
import type { Recording } from "../src/verify/recording.ts";
import { CATALOG_ID, catalogDocument, dataModelOf, toMessages, validate, type Component } from "../src/a2ui/catalog.ts";
import { checkProse } from "../src/a2ui/check.ts";
import { checkModelComponents, declineReason, DEEPER, deeperRole, parseDecline, repairPrompt, parseModelReply, ruleAnswer, ruleReply, scopeOf, SUGGESTED } from "../src/a2ui/concierge.ts";

const rec = JSON.parse(readFileSync(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url), "utf8")) as Recording;
const payees = new Map(rec.providers.map((p) => [p.role, p.payee]));
const view = buildView(rec.brief, Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payees.get(c.role) ?? "")])));
const model = dataModelOf(view);
const p = (path: string) => ({ "@path": path });
const safety = view.answers.find((a) => a.key === "safety")!;
const anId = Object.keys(view.observations)[0]!;

test("SC-038-01: a safety question is answered with the safety verdict and its figures", () => {
  const comps = ruleAnswer("Why is safety marked caution?", view);
  const v = validate(comps, model);
  assert.ok(v.ok, JSON.stringify(v));
  assert.ok(comps.some((c) => c.component === "VerdictCard" && c.answer["@path"] === "/answers/safety"));
  const tiles = comps.find((c) => c.component === "FigureTiles");
  assert.ok(tiles && tiles.component === "FigureTiles" && tiles.items.length >= 1);
  assert.equal(safety.status, "caution");
});

test("every suggested question and a nonsense one give a valid rule answer", () => {
  for (const q of [...SUGGESTED, "tell me a joke", "show me the evidence"]) {
    const v = checkModelComponents(ruleAnswer(q, view), view);
    assert.ok(v.ok, `${q}: ${JSON.stringify(v)}`);
  }
});

test("SC-038-02: prose stating a number no cited observation supports is rejected", () => {
  const top10 = Object.values(view.observations).find((o) => /top.?10/i.test(o.metric))!;
  assert.deepEqual(checkProse(`The ten largest holders own ${top10.readable} [${top10.id}].`, view), []);
  assert.match(checkProse("The ten largest holders own 99.9% of supply.", view).join(), /99\.9/);
  assert.match(checkProse(`The ten largest holders own 12.3% [${top10.id}].`, view).join(), /12\.3/);
  assert.match(checkProse("See [Z9].", view).join(), /Z9/);
  assert.deepEqual(checkProse(`It cost ${view.cost.totalUsdc} USDC [C1].`, view), []);
  const bad: Component[] = [{ id: "root", component: "Column", children: ["t"] }, { id: "t", component: "Text", text: "Holders own 99.9% of supply." }];
  const r = checkModelComponents(bad, view);
  assert.ok(!r.ok && r.reasons.some((x) => /99\.9/.test(x)));
});

test("SC-038-03: unknown components, unknown IDs and literal figures are refused", () => {
  const cases: [unknown, RegExp][] = [
    [[{ id: "root", component: "Column", children: ["x"] }, { id: "x", component: "Chart", data: [1, 2] }], /not in the catalog/],
    [[{ id: "root", component: "Column", children: ["x"] }, { id: "x", component: "FigureTiles", items: [p("/observations/Z99")] }], /names nothing/],
    [[{ id: "root", component: "Column", children: ["x"] }, { id: "x", component: "FigureTiles", items: [{ value: "$1B" }] }], /not a literal/],
    [[{ id: "root", component: "Column", children: ["x"] }, { id: "x", component: "VerdictCard", answer: p("/observations/" + anId) }], /must point under \/answers\//],
    [[{ id: "root", component: "Column", children: ["x"] }, { id: "x", component: "VerdictCard", answer: p("/answers/safety"), color: "red" }], /no property color/],
    [[{ id: "x", component: "Text", text: "hi" }], /no component with id "root"/],
    [[{ id: "root", component: "Column", children: ["x", "y"] }, { id: "x", component: "Text", text: "hi" }], /child y is not defined/],
    [[{ id: "root", component: "Column", children: ["root"] }], /twice/],
    [[{ id: "root", component: "Column", children: [] }, { id: "x", component: "Text", text: "hi" }], /not reachable/],
    ["nope", /no components/],
  ];
  for (const [input, re] of cases) {
    const v = validate(input, model);
    assert.ok(!v.ok, JSON.stringify(input));
    assert.match(v.reasons.join("; "), re);
  }
});

test("SC-038-05: answers travel as A2UI 1.0 createSurface, updateComponents, updateDataModel", () => {
  const comps = ruleAnswer("What did this brief cost?", view);
  const msgs = toMessages("s1", comps, model, { question: "q" });
  assert.deepEqual(msgs.map((m) => Object.keys(m).filter((k) => k !== "version")[0]), ["createSurface", "updateComponents", "updateDataModel"]);
  assert.ok(msgs.every((m) => m.version === "1.0"));
  const create = msgs[0]!;
  assert.ok("createSurface" in create && create.createSurface.catalogId === CATALOG_ID);
  // A2UI 1.0 metadata is a strict object: only extensions.<identifier> is allowed.
  assert.deepEqual(Object.keys(create.createSurface.metadata ?? {}), ["extensions"]);
  assert.deepEqual(create.createSurface.metadata?.extensions, { reddi_redd: { question: "q" } });
  assert.ok("createSurface" in toMessages("s2", comps, model)[0]! && Object.keys((toMessages("s2", comps, model)[0] as { createSurface: { metadata: object } }).createSurface.metadata).length === 0);
  const data = msgs[2]!;
  assert.ok("updateDataModel" in data);
  const value = data.updateDataModel.value as Record<string, unknown>;
  assert.ok(value.cost && value.payments, "only what the components read, and all of it");
  assert.equal(value.observations, undefined);
});

test("model replies are parsed from fenced or bare JSON", () => {
  assert.deepEqual(parseModelReply('```json\n{"components":[1]}\n```'), [1]);
  assert.deepEqual(parseModelReply('Sure! {"components":[2]} done'), [2]);
  assert.equal(parseModelReply("no json"), undefined);
});

test("the published catalog is an A2UI 1.0 catalog listing every component", () => {
  const doc = catalogDocument();
  assert.equal(doc.protocolVersion, "1.0");
  assert.equal(doc.catalogId, CATALOG_ID);
  // The shared catalog (@redditech/reddi-ui, #74) keeps the concierge's first eight components and adds the rest.
  for (const n of ["CitationList", "Column", "CostSummary", "FigureTiles", "ObservationPanel", "PaymentSteps", "Text", "VerdictCard"]) assert.ok(n in doc.components, n);
  assert.equal(doc.$defs.anyComponent.oneOf.length, Object.keys(doc.components).length);
  assert.deepEqual(Object.keys(doc.functions).sort(), ["openExplorerLink", "verifyReceipt"]);
  assert.ok(Object.values(doc.functions).every((f) => (f as { allowedCallers: string }).allowedCallers === "rendererOnly"), "agents can place actions, never call them");
});

test("a failed model answer gets one repair turn that names the failed checks", () => {
  const raw = [
    { id: "root", component: "Column", children: ["t"] },
    { id: "t", component: "Text", text: "The brief cost 0.001438 USDC." },
  ];
  const first = checkModelComponents(raw, view);
  assert.equal(first.ok, false);
  const prompt = repairPrompt(first.ok ? [] : first.reasons);
  assert.match(prompt, /0\.001438/);
  assert.match(prompt, /JSON only/);
  const fixed = checkModelComponents([raw[0], { ...raw[1], text: "The brief cost 0.001438 USDC [C1]." }], view);
  assert.equal(fixed.ok, true, "citing C1 in the same sentence passes");
});

// #136: plain declines for questions the brief's evidence cannot support.
const textOf = (comps: Component[]) => comps.flatMap((c) => (c.component === "Text" ? [c.text] : [])).join(" ");

test("SC-053-03: a lookalike-token question is declined plainly, with what is missing and answerable follow-ups", () => {
  for (const q of ["Are there similar fake tokens?", "Any scam copies of this coin?", "Which tokens impersonate JUP?", "other tokens with the same ticker"]) {
    const s = scopeOf(q, view);
    assert.equal(s.kind, "out", q);
    const r = ruleReply(q, view);
    assert.ok(r.declined && /did not search for other tokens/.test(r.declined), q);
    assert.match(textOf(r.components), /I don't have the confidence to answer that/);
    assert.ok(!r.components.some((c) => c.component === "VerdictCard" || c.component === "FigureTiles"), `${q}: a decline shows no verdicts or figures`);
    assert.ok(r.followUps && r.followUps.length >= 3 && r.followUps.length <= 4);
    const v = checkModelComponents(r.components, view);
    assert.ok(v.ok, JSON.stringify(v));
  }
});

test("forecasts, advice, news and other assets are declined; in-scope questions are not", () => {
  for (const q of ["Will the price go up next week?", "Should I buy JUP?", "What is the latest news about the team?", "Is it better than bitcoin?", "tell me a joke"]) {
    assert.ok(ruleReply(q, view).declined, q);
  }
  for (const q of ["Summarise this brief", "Who controls the mint and freeze keys?", "How concentrated are the holders?", "Is the trading volume real?", "Where do the figures come from?"]) {
    assert.equal(scopeOf(q, view).kind, "topic", q);
    assert.equal(ruleReply(q, view).declined, undefined, q);
  }
});

test("SC-053-05: every follow-up offered after any decline is answerable", () => {
  const offered = new Set<string>();
  for (const q of ["similar fake tokens", "Will it moon?", "Should I invest?", "Any partnerships?", "JUP vs RAY", "what colour is it"]) {
    for (const f of ruleReply(q, view).followUps ?? []) offered.add(f);
  }
  assert.ok(offered.size >= 6);
  for (const f of offered) {
    assert.equal(scopeOf(f, view).kind, "topic", f);
    assert.ok(checkModelComponents(ruleAnswer(f, view), view).ok, f);
  }
});

test("SC-053-04: a model decline is read, and a reason stating a figure is replaced", () => {
  assert.equal(parseDecline('{"decline": "This brief has no data on other tokens."}'), "This brief has no data on other tokens.");
  assert.equal(parseDecline('```json\n{"decline":"No news data."}\n```'), "No news data.");
  assert.equal(parseDecline('{"components": []}'), undefined);
  assert.equal(parseDecline("not json"), undefined);
  assert.equal(declineReason("This brief has no data on other tokens.", view), "This brief has no data on other tokens.");
  assert.doesNotMatch(declineReason("About 40 fake tokens exist.", view), /40/);
  assert.doesNotMatch(declineReason("x".repeat(400), view), /xxxx/);
});

test("go deeper: each preset opens its specialist's whole section from the stored run, with the figures it did not mention", () => {
  for (const d of DEEPER.filter((x) => view.sections.some((s) => s.role === x.role))) {
    assert.equal(scopeOf(d.question, view).kind, "deeper", d.question);
    const comps = ruleAnswer(d.question, view);
    const v = checkModelComponents(comps, view);
    assert.ok(v.ok, `${d.question}: ${JSON.stringify(v)}`);
    assert.ok(comps.some((c) => c.component === "SentenceAudit" && c.section["@path"] === `/sections/${d.role}`), d.question);
    assert.ok(comps.some((c) => c.component === "VerdictCard" && c.answer["@path"] === `/answers/${d.role}`), d.question);
  }
  // Every pool the run returned shows as bars (#151), and a figure drawn there is not listed again as unmentioned.
  const liq = ruleAnswer("Go deeper on liquidity", view);
  const bars = liq.filter((c) => c.component === "PoolBars");
  assert.equal(bars.length, 1);
  const pools = Object.values(view.observations).filter((o) => o.metric === "pool_reserve" && o.unit === "USD" && o.coverage === "present").map((o) => o.id);
  assert.deepEqual((bars[0] as Extract<Component, { component: "PoolBars" }>).items.map((b) => b["@path"].split("/").pop()), pools.slice(0, 12));
  const table = liq.find((c) => c.id === "unmentioned") as Extract<Component, { component: "StepTable" }> | undefined;
  assert.ok(!table || table.rows.every((r) => !pools.slice(0, 12).includes(r.figure["@path"].split("/").pop()!)));
  assert.equal(deeperRole("Tell me more about the holders"), "safety");
  assert.equal(deeperRole("Is there enough exit liquidity?"), undefined);
});

test("go deeper on a section without its own answer or pack (#142 post-quantum) shows its sentences only", () => {
  const safetySection = view.sections.find((s) => s.role === "safety")!;
  const pqView = { ...view, sections: [...view.sections, { ...safetySection, role: "post-quantum", title: "Post-quantum exposure" }] };
  assert.equal(scopeOf("Go deeper on post-quantum exposure", pqView).kind, "deeper");
  const comps = ruleAnswer("Go deeper on post-quantum exposure", pqView);
  const v = checkModelComponents(comps, pqView);
  assert.ok(v.ok, JSON.stringify(v));
  assert.ok(comps.some((c) => c.component === "SentenceAudit" && c.section["@path"] === "/sections/post-quantum"));
  assert.ok(!comps.some((c) => c.component === "VerdictCard" || c.component === "PoolBars" || c.component === "StepTable"));
  // Without that section the preset is not offered as a deeper question.
  assert.notEqual(scopeOf("Go deeper on post-quantum exposure", view).kind, "deeper");
});

test("go deeper on post-quantum lays out the whole key trace, plans and news (#142 demo)", () => {
  const pq = JSON.parse(readFileSync(new URL("../fixtures/a2ui/jup-v6-post-quantum.json", import.meta.url), "utf8")) as { section: (typeof view.sections)[number]; observations: typeof view.observations };
  const pqView = { ...view, sections: [...view.sections, pq.section], observations: { ...view.observations, ...pq.observations } };
  const reply = ruleReply("Go deeper on post-quantum exposure", pqView);
  const comps = reply.components;
  assert.ok(validate(comps, dataModelOf(pqView)).ok);
  assert.ok(comps.length <= 24);
  const byId = new Map(comps.map((c) => [c.id, c]));
  // The headline figure has a plain label, not the metric name.
  const hero = byId.get("hero") as Extract<Component, { component: "ResultHero" }>;
  assert.equal(hero.figure["@path"], "/observations/S39");
  assert.match(hero.label, /Ed25519 wallet keys/);
  assert.match(hero.status ?? "", /not determined/);
  // Every traced control is a row; controls a key could exercise get their stored note, cited.
  const controls = byId.get("controls") as Extract<Component, { component: "StepTable" }>;
  assert.deepEqual(controls.rows.map((r) => r.figure["@path"]), ["S29", "S30", "S31", "S32"].map((id) => `/observations/${id}`));
  assert.ok(controls.rows.every((r) => !/_/.test(r.label)));
  const texts = comps.filter((c): c is Extract<Component, { component: "Text" }> => c.component === "Text");
  assert.ok(texts.some((t) => t.text.endsWith("[S31]")));
  assert.ok(!texts.some((t) => t.text.endsWith("[S29]")), "a control nobody holds is not quoted again");
  // Plans: the issuer's (none found), the team's channels and the verifier register, each cited.
  for (const id of ["S34", "S35", "S33"]) assert.ok(texts.some((t) => t.text.endsWith(`[${id}]`)), id);
  // News: a found Solana article is quoted, a zero count is not.
  assert.ok(texts.some((t) => t.text.endsWith("[S38]")));
  assert.ok(!texts.some((t) => t.text.endsWith("[S36]")));
  assert.ok(texts.every((t) => t.text.length <= 700));
  assert.ok(comps.some((c) => c.component === "SentenceAudit" && c.section["@path"] === "/sections/post-quantum"));
  // Safety's go deeper no longer lists the post-quantum evidence as "not mentioned": it has its own section.
  const safety = ruleAnswer("Go deeper on safety", pqView).find((c) => c.id === "unmentioned") as Extract<Component, { component: "StepTable" }> | undefined;
  assert.ok(!safety || safety.rows.every((r) => !Object.keys(pq.observations).includes(r.figure["@path"].split("/").pop()!)));
});

test("go deeper on post-quantum pairs each control with the multisig that signs for it (USDC v6)", () => {
  const pq = JSON.parse(readFileSync(new URL("../fixtures/a2ui/usdc-v6-post-quantum.json", import.meta.url), "utf8")) as { section: (typeof view.sections)[number]; observations: typeof view.observations };
  const pqView = { ...view, sections: [...view.sections, pq.section], observations: { ...view.observations, ...pq.observations } };
  const comps = ruleAnswer("Go deeper on post-quantum exposure", pqView);
  assert.ok(validate(comps, dataModelOf(pqView)).ok);
  const controls = comps.find((c) => c.id === "controls") as Extract<Component, { component: "StepTable" }>;
  // mint, its 2-of-4 multisig, freeze, its 2-of-4 multisig, metadata, its 2-of-3 multisig, the token program; no owner-program rows.
  assert.deepEqual(controls.rows.map((r) => r.figure["@path"].split("/").pop()), ["S27", "S26", "S30", "S29", "S33", "S32", "S34"]);
  assert.match(controls.rows[1]!.label, /Multisig signatures needed \(2 of 4 signers\)/);
  const hero = comps.find((c) => c.id === "hero") as Extract<Component, { component: "ResultHero" }>;
  assert.equal(hero.figure["@path"], "/observations/S41");
  assert.ok(!/not determined/.test(hero.status ?? ""));
  // Circle's published plan is quoted with its citation.
  assert.ok(comps.some((c) => c.component === "Text" && /^Circle \(USDC issuer\)/.test(c.text) && c.text.endsWith("[S36]")));
});

test("go deeper on post-quantum still fits one surface with three paid follow-ups (#144, USDC v6)", () => {
  const pq = JSON.parse(readFileSync(new URL("../fixtures/a2ui/usdc-v6-post-quantum.json", import.meta.url), "utf8")) as { section: (typeof view.sections)[number]; observations: typeof view.observations };
  const more = [1, 2, 3, 4].map((n) => ({ ...pq.section, role: `post-quantum-deeper-${n}`, title: `Post-quantum exposure, paid follow-up ${n}` }));
  const pqView = { ...view, sections: [...view.sections, pq.section, ...more], observations: { ...view.observations, ...pq.observations } };
  const comps = ruleAnswer("Go deeper on post-quantum exposure", pqView);
  assert.ok(validate(comps, dataModelOf(pqView)).ok, JSON.stringify(validate(comps, dataModelOf(pqView))));
  // The newest three follow-ups are shown, after the brief's own sentences.
  assert.deepEqual(comps.filter((c) => c.component === "SentenceAudit").map((c) => c.section["@path"]), ["/sections/post-quantum", "/sections/post-quantum-deeper-2", "/sections/post-quantum-deeper-3", "/sections/post-quantum-deeper-4"]);
  assert.ok(comps.some((c) => c.id === "hero") && comps.some((c) => c.id === "controls"));
});

test("each Go deeper answer opens with the pictures its evidence supports (#151)", () => {
  const kinds = (q: string) => ruleAnswer(q, view).map((c) => c.component);
  const market = kinds("Go deeper on market");
  assert.ok(market.includes("ResultHero") && market.includes("FigureTiles"), market.join());
  const liquidity = kinds("Go deeper on liquidity");
  assert.ok(liquidity.includes("PoolBars"), liquidity.join());
  const safety = kinds("Go deeper on safety");
  assert.ok(safety.includes("AuthorityChecks") && safety.includes("HolderConcentration"), safety.join());
  // Pictures come before the sentences, so a reader sees the shape of the evidence first.
  for (const q of ["Go deeper on market", "Go deeper on liquidity", "Go deeper on safety"]) {
    const c = ruleAnswer(q, view).map((x) => x.component);
    assert.ok(c.findIndex((x) => ["ResultHero", "PoolBars", "AuthorityChecks"].includes(x)) < c.indexOf("SentenceAudit"), q);
  }
});

test("a pool with a long note still gives a valid Go deeper answer: row labels stop at 80 characters (#151)", () => {
  const long = "Independent check of L1 (pool_reserve) from DexScreener. Same pool's liquidity on DexScreener (both sides, USD).";
  const extra = Object.fromEntries(Array.from({ length: 3 }, (_, i) => [`L9${i}`, { id: `L9${i}`, metric: "pool_reserve_dexscreener", unit: "USD", value: 1000 + i, exact: `${1000 + i} USD`, readable: `$${1000 + i}`, coverage: "present", note: long, source: "dexscreener" }]));
  const v2 = { ...view, observations: { ...view.observations, ...extra } } as typeof view;
  const comps = ruleAnswer("Go deeper on liquidity", v2);
  assert.ok(validate(comps, dataModelOf(v2)).ok, JSON.stringify(validate(comps, dataModelOf(v2))));
});

test("go deeper on post-quantum shows who holds each control as checks (#151, USDC v6)", () => {
  const pq = JSON.parse(readFileSync(new URL("../fixtures/a2ui/usdc-v6-post-quantum.json", import.meta.url), "utf8")) as { section: (typeof view.sections)[number]; observations: typeof view.observations };
  const pqView = { ...view, sections: [...view.sections, pq.section], observations: { ...view.observations, ...pq.observations } };
  const comps = ruleAnswer("Go deeper on post-quantum exposure", pqView);
  assert.ok(validate(comps, dataModelOf(pqView)).ok);
  const checks = comps.find((c) => c.id === "v_controls") as Extract<Component, { component: "AuthorityChecks" }> | undefined;
  assert.ok(checks && checks.items.length >= 2);
  assert.ok(checks.items.every((b) => pqView.observations[b["@path"].split("/").pop()!]!.metric.startsWith("control_")));
});

test("SC-007-02: Go deeper rejects conflicting labels and unsupported decimal prices", () => {
  const price = Object.values(view.observations).find((o) => o.metric === "price")!;
  const sample = { ...view, observations: { [price.id]: { ...price, exact: "0.01 USD" } } };
  const reasons = (text: string) => checkProse(text + " [" + price.id + "].", sample);
  assert.deepEqual(reasons("Price $.01"), []);
  for (const text of ["Price $.99", "Price $9e-2", "Volume is $0.01", "Price 0.01%"]) {
    assert.ok(reasons(text).length, text);
  }
});
