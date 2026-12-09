/** A2UI 1.0 export of the catalog for outside agents and hosts (#77, UC-035). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { z } from "zod";
import { Catalog, MessageProcessor, STRICT_VALIDATION, basicCatalog, createFunctionImplementation, type CatalogApi } from "@a2ui/web_core/v1_0";
import { signedReceipt } from "../src/receipts.ts";
import { buildView, type BriefView } from "../src/view.ts";
import type { Recording } from "../src/verify/recording.ts";
import { handleMcp, REDD_A2UI_META, type McpTools } from "../src/mcp.ts";
import { BASIC_CATALOG_ID, CATALOG_ID, A2UI_MIME, exportedCatalog, loadedCatalog } from "../src/a2ui/export.ts";
import { MODERN_CAPS_KEY, pickCatalog, rendererCatalogs } from "../src/a2ui/negotiate.ts";
import { basicDataModel, briefMessages, cardMessages, conformanceErrors } from "../src/a2ui/brief-view.ts";

const rec = JSON.parse(readFileSync(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url), "utf8")) as Recording;
const payee = (role: string) => rec.providers.find((p) => p.role === role)!.payee;
const receipts = Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payee(c.role))]));
const view: BriefView = buildView(rec.brief, receipts);

const RUN = "0b9c2f6e-6a1f-4d55-9a57-3c4e1f0a9b11";
const body = { id: RUN, status: "done", mode: "live", brief: { asset: { symbol: "JUP" } } };
const server = { name: "reddi-redd", version: "0.1.0" };
const tools: McpTools = {
  findToken: async () => ({ body: { candidates: [] }, isError: false }),
  brief: async () => ({ body, isError: false }),
  briefView: async (b) => (b.id === RUN ? view : null),
};
const call = (params: Record<string, unknown>, t: McpTools = tools) =>
  handleMcp({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "due_diligence_brief", arguments: { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" }, ...params } }, t, server) as Promise<{
    result: { content: Array<Record<string, any>>; structuredContent: unknown; isError: boolean; _meta?: Record<string, any> };
  }>;
const modern = (ids: string[]) => ({ _meta: { [MODERN_CAPS_KEY]: { extensions: { "org.a2ui/ui": { rendererCapabilities: { "1.0": { supportedCatalogIds: ids } } } } } } });
const legacy = (ids: string[]) => ({ _meta: { a2ui: { rendererCapabilities: { "1.0": { supportedCatalogIds: ids } } } } });
const a2uiOf = (r: Awaited<ReturnType<typeof call>>) => r.result.content.find((c) => c.type === "resource" && c.resource?.mimeType === A2UI_MIME);

test("UC-035 step 1: the published catalog is an A2UI 1.0 catalog the official core loads, built from catalog.ts", () => {
  const doc = exportedCatalog();
  const allowed = ["$schema", "$id", "protocolVersion", "title", "description", "catalogId", "instructions", "metadata", "components", "functions", "$defs"];
  assert.deepEqual(Object.keys(doc).filter((k) => !allowed.includes(k)), [], "only spec top-level keys");
  assert.equal(doc.protocolVersion, "1.0");
  assert.equal(doc.catalogId, CATALOG_ID);
  const cat = loadedCatalog();
  assert.equal(cat.id, CATALOG_ID);
  for (const name of ["Column", "Text", "VerdictCard", "FigureTiles", "CitationList", "ObservationPanel", "PaymentSteps", "CostSummary"]) assert.ok(cat.components.has(name), name);
  for (const name of ["openExplorerLink", "verifyReceipt"]) assert.ok(cat.functions.has(name), name);
});

test("UC-035 step 3: functions keep their limits in the export", () => {
  const f = exportedCatalog().functions as Record<string, Record<string, unknown>>;
  assert.equal(f.openExplorerLink!.allowedCallers, "rendererOnly");
  assert.equal(f.openExplorerLink!.requiresUserActivation, true);
  assert.equal(f.verifyReceipt!.allowedCallers, "rendererOnly");
  // ...and the official core reads them that way, not just the JSON.
  const fns = loadedCatalog().functions;
  assert.equal(fns.get("openExplorerLink")!.requiresUserActivation, true);
  assert.equal(fns.get("openExplorerLink")!.allowedCallers ?? "rendererOnly", "rendererOnly");
  assert.equal(fns.get("verifyReceipt")!.allowedCallers ?? "rendererOnly", "rendererOnly");
});

test("SC-035-01: a composed brief in our catalog passes the official A2UI 1.0 core with strict validation", () => {
  const built = briefMessages(view, CATALOG_ID, "brief_1");
  assert.ok(built.ok, built.ok ? "" : built.reasons.join("; "));
  const p = new MessageProcessor([loadedCatalog() as never], undefined, { validationConfig: STRICT_VALIDATION });
  assert.deepEqual(p.processMessagesWithErrors(built.messages), []);
  const surface = p.model.surfacesMap.get("brief_1")!;
  assert.ok(surface, "surface created");
  const comps = [...surface.componentsModel.componentsMap.values()].map((c) => c.type);
  assert.ok(comps.includes("VerdictCard") && comps.includes("CostSummary"), comps.join(","));
});

test("SC-035-01: the same brief in the A2UI basic catalog passes too, for hosts that only ship the basic catalog", () => {
  const built = briefMessages(view, BASIC_CATALOG_ID, "brief_basic");
  assert.ok(built.ok, built.ok ? "" : built.reasons.join("; "));
});

test("numbers bind to stored evidence: no component carries a digit; every figure is a path into the stored view", () => {
  for (const id of [CATALOG_ID, BASIC_CATALOG_ID]) {
    const built = briefMessages(view, id, "s");
    assert.ok(built.ok);
    const comps = (built.messages[1] as { updateComponents: { components: unknown[] } }).updateComponents.components;
    for (const c of comps) {
      // Ids and child references name components, not figures.
      const { id: _id, children: _c, child: _ch, ...props } = c as Record<string, unknown>;
      const literal = JSON.stringify(props).replace(/"@path":"[^"]*"/g, "");
      assert.doesNotMatch(literal, /\d/, `${JSON.stringify(c)} has a literal figure`);
    }
  }
  // Every basic-catalog figure line is the stored observation's own readable value and ID.
  for (const line of basicDataModel(view).figures) {
    const id = /\[([^\]]+)\]$/.exec(line)![1]!;
    assert.ok(line.includes(view.observations[id]!.readable), line);
  }
});

test("the server refuses a view the official core rejects (unknown component, dangling child)", () => {
  const bad = [
    { version: "1.0", createSurface: { surfaceId: "x", catalogId: CATALOG_ID } },
    { version: "1.0", updateComponents: { surfaceId: "x", components: [{ id: "root", component: "Column", children: ["gone"] }, { id: "f", component: "PriceChart" }] } },
  ];
  const errs = conformanceErrors(loadedCatalog(), bad);
  assert.ok(errs.some((e) => /Unknown component type 'PriceChart'/.test(e)), errs.join("\n"));
});

test("SC-035-02: an agent cannot call the explorer link function; a renderer-callable function still runs", async () => {
  const opened: string[] = [];
  const echoed: string[] = [];
  const base = loadedCatalog();
  const open = createFunctionImplementation(
    { name: "openExplorerLink", returnType: "void", schema: z.object({ url: z.string() }), allowedCallers: "rendererOnly", requiresUserActivation: true },
    (a) => void opened.push(a.url),
  );
  // Control: the same route reaches a function the agent IS allowed to call.
  const echo = createFunctionImplementation({ name: "echo", returnType: "string", schema: z.object({ v: z.string() }), allowedCallers: "rendererOrAgent" }, (a) => {
    echoed.push(a.v);
    return a.v;
  });
  const renderer = (base as unknown as Catalog<never, never>).withEntries([...base.components.values()] as never[], [open, echo] as never[]);
  const p = new MessageProcessor([renderer as never], undefined, { validationConfig: STRICT_VALIDATION });
  p.processMessages([{ version: "1.0", createSurface: { surfaceId: "s", catalogId: CATALOG_ID } }]);
  const callFn = (id: string, fn: Record<string, unknown>) => p.processMessagesAsync([{ version: "1.0", callRendererFunction: { surfaceId: "s", functionCallId: id, callFunction: { ...fn, catalogId: CATALOG_ID } } } as never]);

  const okRes = await callFn("c1", { "@call": "echo", args: { v: "hi" } });
  assert.deepEqual(echoed, ["hi"], "control function ran");
  assert.equal(JSON.stringify(okRes).includes("INVALID_FUNCTION_CALL"), false);

  const res = await callFn("c2", { "@call": "openExplorerLink", args: { url: "https://explorer.solana.com/address/x?cluster=devnet" } });
  assert.deepEqual(opened, [], "the link was not opened");
  assert.match(JSON.stringify(res), /INVALID_FUNCTION_CALL/);
});

test("SC-035-03: a client that does not advertise A2UI gets the existing JSON answer, unchanged", async () => {
  const plain = await call({});
  const without = await call({}, { ...tools, briefView: undefined });
  assert.deepEqual(plain, without, "same answer as before #77");
  assert.equal(plain.result.content.length, 1);
  assert.equal(plain.result.content[0]!.type, "text");
  assert.deepEqual(JSON.parse(plain.result.content[0]!.text), body);
  assert.deepEqual(plain.result.structuredContent, body);
  assert.equal(plain.result._meta, undefined);
  // A client that renders only some other catalog is a client without A2UI for us.
  assert.equal(a2uiOf(await call(modern(["https://example.com/other.json"]))), undefined);
});

test("UC-035 step 2: a client that advertises our catalog gets application/a2ui+json beside the same JSON", async () => {
  for (const params of [modern([CATALOG_ID]), legacy([CATALOG_ID, BASIC_CATALOG_ID])]) {
    const r = await call(params);
    assert.equal(r.result.content[0]!.type, "text", "text first, for hosts that ignore A2UI");
    assert.deepEqual(r.result.structuredContent, body);
    const res = a2uiOf(r)!;
    assert.ok(res, "has an A2UI resource");
    assert.equal(res.resource.uri, `a2ui://reddi-redd/brief/${RUN}`);
    const msgs = JSON.parse(res.resource.text) as Array<Record<string, any>>;
    assert.ok(msgs.every((m) => m.version === "1.0"));
    assert.equal(msgs[0]!.createSurface.catalogId, CATALOG_ID);
    assert.deepEqual(msgs[0]!.createSurface.metadata, { extensions: { reddi_redd: { runId: RUN } } });
    assert.deepEqual(res.annotations, { audience: ["user"] });
  }
  const basic = a2uiOf(await call(modern([BASIC_CATALOG_ID])))!;
  assert.equal(JSON.parse(basic.resource.text)[0].createSurface.catalogId, BASIC_CATALOG_ID);
});

test("no A2UI for an error, an unfinished run or a run without a stored view; the reason is in _meta", async () => {
  const err = await call(modern([CATALOG_ID]), { ...tools, brief: async () => ({ body: { error: "quote_over_cap" }, isError: true }) });
  assert.equal(a2uiOf(err), undefined);
  assert.equal(err.result._meta, undefined);
  const running = await call(modern([CATALOG_ID]), { ...tools, brief: async () => ({ body: { id: RUN, status: "running" }, isError: false }) });
  assert.equal(a2uiOf(running), undefined);
  assert.match(running.result._meta![REDD_A2UI_META].withheld[0], /still running/);
  const missing = await call(modern([CATALOG_ID]), { ...tools, briefView: async () => null });
  assert.equal(a2uiOf(missing), undefined);
});

test("negotiation: modern client capabilities win over legacy; ours is preferred over basic", () => {
  assert.equal(rendererCatalogs({}), null);
  assert.equal(rendererCatalogs({ _meta: { a2ui: { rendererCapabilities: { "0.9": { supportedCatalogIds: [CATALOG_ID] } } } } }), null, "only 1.0 counts");
  const both = { _meta: { ...modern([BASIC_CATALOG_ID])._meta, ...legacy([CATALOG_ID])._meta } };
  assert.deepEqual(rendererCatalogs(both), [BASIC_CATALOG_ID]);
  assert.equal(pickCatalog([BASIC_CATALOG_ID, CATALOG_ID]), CATALOG_ID);
  assert.equal(pickCatalog(["x"]), null);
  assert.equal(basicCatalog.id, BASIC_CATALOG_ID);
});

test("initialize advertises A2UI 1.0 agent capabilities", async () => {
  const init = (await handleMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } }, tools, server)) as { result: { capabilities: Record<string, any> } };
  assert.deepEqual(init.result.capabilities.extensions["org.a2ui/ui"].agentCapabilities["1.0"], { supportedCatalogIds: [CATALOG_ID, BASIC_CATALOG_ID], acceptsInlineCatalogs: false });
});

test("card for another app (GapWatch #65): answers, key figures and sources, checked by the official core", () => {
  const built = cardMessages(view, "card_1", { runId: RUN });
  assert.ok(built.ok, built.ok ? "" : built.reasons.join("; "));
  const comps = (built.messages[1] as { updateComponents: { components: Array<{ component: string }> } }).updateComponents.components.map((c) => c.component);
  assert.deepEqual([...new Set(comps)].sort(), ["CitationList", "Column", "FigureTiles", "Text", "VerdictCard"]);
  const model = (built.messages[2] as { updateDataModel: { value: Record<string, unknown> } }).updateDataModel.value;
  assert.equal(model.payments, undefined, "no payments on the card");
});

// lib/server/store.ts imports "server-only", which resolves only under the react-server condition.
test("card lookup: the newest finished run on the mint that stored its brief; nothing for another mint", () => {
  const script = `
    delete process.env.REDD_DATABASE_URL;
    const { store } = await import(${JSON.stringify(new URL("../lib/server/store.ts", import.meta.url).pathname)});
    const s = store();
    const M = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
    for (const id of ["old", "new", "failed", "nobrief"]) await s.create({ id, mode: "live", settlement: "solana-devnet", query: "JUP", mint: M });
    (await s.get("old")).createdAt = "2026-12-01T00:00:00.000Z";
    (await s.get("nobrief")).createdAt = "2026-12-31T00:00:00.000Z";
    await s.finish("old", "done", "md", "0", {}, { synthetic: false });
    await s.finish("new", "done", "md", "0", {}, { synthetic: false });
    await s.finish("failed", "failed", null, "0");
    await s.finish("nobrief", "done", "md", "0", {});
    console.log(JSON.stringify({ hit: (await s.latestBrief(M))?.id, miss: (await s.latestBrief("So11111111111111111111111111111111111111112"))?.id ?? null }));
  `;
  const r = spawnSync(process.execPath, ["--conditions", "react-server", "--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout.trim().split("\n").at(-1)!), { hit: "new", miss: null });
});

void (null as unknown as CatalogApi);
