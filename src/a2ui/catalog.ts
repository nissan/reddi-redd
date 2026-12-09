/**
 * The due-diligence component catalog an agent may answer with (#82), and the A2UI 1.0
 * messages that carry an answer to the page.
 *
 * The agent never writes a figure into a component. It names components and points them at
 * the brief's own data with {"@path": ...}; the server builds the data model from the stored
 * brief, so every value a component shows is one the brief already proved. Prose goes in Text,
 * and the server holds Text to the claim checker's rule (see check.ts).
 *
 * Kept free of React and of dependencies so a package (nissan/reddi-ui, #74) can lift it as is.
 */
import type { Answer } from "../answers.ts";
import type { BriefView, ViewObservation } from "../view.ts";

export const A2UI_VERSION = "1.0";
export const CATALOG_ID = "https://reddi-redd-web.vercel.app/a2ui/catalog/v1.json";

export type Bound = { "@path": string };

export type Component =
  | { id: string; component: "Column"; children: string[] }
  | { id: string; component: "Text"; text: string; variant?: "body" | "caption" }
  | { id: string; component: "VerdictCard"; answer: Bound }
  | { id: string; component: "FigureTiles"; items: Bound[] }
  | { id: string; component: "CitationList"; items: Bound[] }
  | { id: string; component: "ObservationPanel"; observation: Bound }
  | { id: string; component: "PaymentSteps"; payments: Bound }
  | { id: string; component: "CostSummary"; cost: Bound; checker: Bound };

export type ComponentName = Component["component"];

/** What the agent is told about each component: the prompt and the published catalog share this. */
export const COMPONENTS: Record<ComponentName, { description: string; props: Record<string, string> }> = {
  Column: { description: "Stacks children top to bottom. The root of every answer.", props: { children: "array of component ids" } },
  Text: { description: "Short prose. Cite evidence as [S4]; any number must equal a cited observation.", props: { text: "string", variant: '"body" | "caption" (optional)' } },
  VerdictCard: { description: "One of the brief's three rule-based answers with its status, headline and cited points.", props: { answer: '{"@path": "/answers/market" | "/answers/liquidity" | "/answers/safety"}' } },
  FigureTiles: { description: "One to four observations as large labelled figures.", props: { items: '[{"@path": "/observations/<ID>"}] (1-4)' } },
  CitationList: { description: "Observations as a list: metric, readable value, source.", props: { items: '[{"@path": "/observations/<ID>"}] (1-12)' } },
  ObservationPanel: { description: "Full provenance of one observation: exact value, endpoint, JSON pointer, time, digest.", props: { observation: '{"@path": "/observations/<ID>"}' } },
  PaymentSteps: { description: "Each specialist hired: tokens, receipt and USDC charged, with in-browser receipt verification.", props: { payments: '{"@path": "/payments"}' } },
  CostSummary: { description: "What the brief cost (specialists, data, total) and the claim checker's result.", props: { cost: '{"@path": "/cost"}', checker: '{"@path": "/checker"}' } },
};

/** The brief's data, as the components read it. Built only from the stored brief. */
export interface DataModel {
  asset: BriefView["asset"];
  answers: Partial<Record<Answer["key"], Answer>>;
  observations: Record<string, ViewObservation>;
  payments?: BriefView["payments"];
  cost: BriefView["cost"];
  checker: BriefView["checker"];
}

export function dataModelOf(view: BriefView): DataModel {
  return {
    asset: view.asset,
    answers: Object.fromEntries(view.answers.map((a) => [a.key, a])),
    observations: view.observations,
    ...(view.payments ? { payments: view.payments } : {}),
    cost: view.cost,
    checker: view.checker,
  };
}

/** Resolve a JSON Pointer in the data model; undefined when it names nothing. */
export function resolve(model: DataModel, path: string): unknown {
  if (!path.startsWith("/")) return undefined;
  let at: unknown = model;
  for (const raw of path.slice(1).split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (at === null || typeof at !== "object" || !Object.prototype.hasOwnProperty.call(at, key)) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

const ID = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;
const isBound = (v: unknown): v is Bound => !!v && typeof v === "object" && typeof (v as Bound)["@path"] === "string" && Object.keys(v).length === 1;

/**
 * Check components against the catalog and the data model. Returns the components, typed,
 * or the reasons they cannot be shown. Unknown components, unknown props, paths that name
 * nothing and a tree that does not hang from "root" are all refused.
 */
export function validate(input: unknown, model: DataModel): { ok: true; components: Component[] } | { ok: false; reasons: string[] } {
  const reasons: string[] = [];
  if (!Array.isArray(input) || input.length === 0) return { ok: false, reasons: ["no components"] };
  if (input.length > 24) return { ok: false, reasons: ["more than 24 components"] };
  const byId = new Map<string, Component>();
  const boundTo = (c: Record<string, unknown>, prop: string, prefix: string, opts: { min?: number; max?: number; list?: boolean } = {}) => {
    const v = c[prop];
    const list = opts.list ? (Array.isArray(v) ? v : null) : [v];
    if (!list) return reasons.push(`${c.id}: ${prop} must be a list`);
    if (opts.min !== undefined && list.length < opts.min) reasons.push(`${c.id}: ${prop} needs at least ${opts.min}`);
    if (opts.max !== undefined && list.length > opts.max) reasons.push(`${c.id}: ${prop} allows at most ${opts.max}`);
    for (const b of list) {
      if (!isBound(b)) { reasons.push(`${c.id}: ${prop} must be bound with {"@path": ...}, not a literal`); continue; }
      const p = b["@path"];
      if (!p.startsWith(prefix)) reasons.push(`${c.id}: ${prop} must point under ${prefix}`);
      else if (resolve(model, p) === undefined) reasons.push(`${c.id}: ${p} names nothing in this brief`);
    }
  };
  const allowedProps: Record<ComponentName, string[]> = {
    Column: ["children"], Text: ["text", "variant"], VerdictCard: ["answer"], FigureTiles: ["items"], CitationList: ["items"],
    ObservationPanel: ["observation"], PaymentSteps: ["payments"], CostSummary: ["cost", "checker"],
  };
  for (const raw of input) {
    if (!raw || typeof raw !== "object") { reasons.push("a component is not an object"); continue; }
    const c = raw as Record<string, unknown>;
    if (typeof c.id !== "string" || !ID.test(c.id)) { reasons.push(`bad component id ${JSON.stringify(c.id)}`); continue; }
    if (byId.has(c.id)) { reasons.push(`duplicate id ${c.id}`); continue; }
    const name = c.component as ComponentName;
    if (typeof name !== "string" || !(name in COMPONENTS)) { reasons.push(`${c.id}: ${JSON.stringify(c.component)} is not in the catalog`); continue; }
    for (const k of Object.keys(c)) if (k !== "id" && k !== "component" && !allowedProps[name].includes(k)) reasons.push(`${c.id}: ${name} has no property ${k}`);
    switch (name) {
      case "Column":
        if (!Array.isArray(c.children) || !c.children.every((x) => typeof x === "string")) reasons.push(`${c.id}: children must be ids`);
        break;
      case "Text":
        if (typeof c.text !== "string" || !c.text.trim() || c.text.length > 700) reasons.push(`${c.id}: text must be 1-700 characters`);
        if (c.variant !== undefined && c.variant !== "body" && c.variant !== "caption") reasons.push(`${c.id}: unknown variant`);
        break;
      case "VerdictCard": boundTo(c, "answer", "/answers/"); break;
      case "FigureTiles": boundTo(c, "items", "/observations/", { list: true, min: 1, max: 4 }); break;
      case "CitationList": boundTo(c, "items", "/observations/", { list: true, min: 1, max: 12 }); break;
      case "ObservationPanel": boundTo(c, "observation", "/observations/"); break;
      case "PaymentSteps": boundTo(c, "payments", "/payments"); break;
      case "CostSummary": boundTo(c, "cost", "/cost"); boundTo(c, "checker", "/checker"); break;
    }
    byId.set(c.id, c as unknown as Component);
  }
  const root = byId.get("root");
  if (!root) reasons.push('no component with id "root"');
  else {
    // Every component hangs from root exactly once; no cycles, no dangling children.
    const seen = new Set<string>();
    const walk = (id: string, depth: number) => {
      if (depth > 6) return reasons.push("tree deeper than 6");
      if (seen.has(id)) return reasons.push(`${id} appears twice in the tree`);
      seen.add(id);
      const c = byId.get(id);
      if (!c) return reasons.push(`child ${id} is not defined`);
      if (c.component === "Column") for (const ch of c.children) walk(ch, depth + 1);
    };
    walk("root", 0);
    for (const id of byId.keys()) if (!seen.has(id)) reasons.push(`${id} is not reachable from root`);
  }
  return reasons.length ? { ok: false, reasons: [...new Set(reasons)] } : { ok: true, components: [...byId.values()] };
}

/** The observation and answer paths a set of components reads, so the data model sent is only what is shown. */
function pathsOf(components: Component[]): string[] {
  const out: string[] = [];
  for (const c of components) for (const v of Object.values(c)) {
    for (const b of Array.isArray(v) ? v : [v]) if (isBound(b)) out.push(b["@path"]);
  }
  return out;
}

/** Copy only the referenced parts of the model (plus the asset), keyed the same way. */
export function slice(model: DataModel, components: Component[]): Partial<DataModel> {
  const out: Record<string, unknown> = { asset: model.asset };
  for (const p of pathsOf(components)) {
    const [top, key] = p.slice(1).split("/");
    if (!top) continue;
    if (key === undefined) out[top] = (model as unknown as Record<string, unknown>)[top];
    else {
      const bucket = (out[top] ??= {}) as Record<string, unknown>;
      bucket[key] = resolve(model, `/${top}/${key}`);
    }
  }
  return out as Partial<DataModel>;
}

export type A2uiMessage =
  | { version: "1.0"; createSurface: { surfaceId: string; catalogId: string; metadata?: { extensions?: Record<string, unknown> } } }
  | { version: "1.0"; updateComponents: { surfaceId: string; components: Component[] } }
  | { version: "1.0"; updateDataModel: { surfaceId: string; path: string; value: unknown } };

/** Key for this app's own surface metadata. A2UI 1.0 only allows metadata under extensions.<identifier>. */
export const METADATA_EXTENSION = "reddi_redd";

/** An answer as the A2UI 1.0 stream the page renders: create the surface, send components, send their data. */
export function toMessages(surfaceId: string, components: Component[], model: DataModel, metadata: Record<string, unknown> = {}): A2uiMessage[] {
  const meta = Object.keys(metadata).length ? { extensions: { [METADATA_EXTENSION]: metadata } } : {};
  return [
    { version: A2UI_VERSION, createSurface: { surfaceId, catalogId: CATALOG_ID, metadata: meta } },
    { version: A2UI_VERSION, updateComponents: { surfaceId, components } },
    { version: A2UI_VERSION, updateDataModel: { surfaceId, path: "/", value: slice(model, components) } },
  ];
}

/** The catalog as an A2UI 1.0 catalog document (JSON Schema), generated from COMPONENTS. */
export function catalogDocument() {
  const bound = (prefix: string) => ({ type: "object", properties: { "@path": { type: "string", pattern: `^${prefix.replace(/\//g, "\\/")}` } }, required: ["@path"], additionalProperties: false });
  const comp = (name: ComponentName, properties: Record<string, unknown>, required: string[]) => ({
    type: "object",
    description: COMPONENTS[name].description,
    properties: { component: { const: name }, id: { type: "string" }, ...properties },
    required: ["component", "id", ...required],
    additionalProperties: false,
  });
  const components = {
    Column: comp("Column", { children: { type: "array", items: { type: "string" } } }, ["children"]),
    Text: comp("Text", { text: { type: "string", maxLength: 700 }, variant: { enum: ["body", "caption"] } }, ["text"]),
    VerdictCard: comp("VerdictCard", { answer: bound("/answers/") }, ["answer"]),
    FigureTiles: comp("FigureTiles", { items: { type: "array", minItems: 1, maxItems: 4, items: bound("/observations/") } }, ["items"]),
    CitationList: comp("CitationList", { items: { type: "array", minItems: 1, maxItems: 12, items: bound("/observations/") } }, ["items"]),
    ObservationPanel: comp("ObservationPanel", { observation: bound("/observations/") }, ["observation"]),
    PaymentSteps: comp("PaymentSteps", { payments: bound("/payments") }, ["payments"]),
    CostSummary: comp("CostSummary", { cost: bound("/cost"), checker: bound("/checker") }, ["cost", "checker"]),
  };
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: CATALOG_ID,
    catalogId: CATALOG_ID,
    protocolVersion: A2UI_VERSION,
    title: "Reddi-REDD due-diligence components",
    description: "Components for answers about a CoinGecko-checked due-diligence brief. Values are bound to the brief's data model; literal figures appear only in Text, which the server claim-checks.",
    instructions: "Answer with a Column root. Bind every figure with {\"@path\"}; never write a number into a component. In Text, cite evidence as [ID] and state a number only when it equals a cited observation.",
    components,
    // Renderer-only actions: the page runs them on a person's tap; an agent can place them but never call them.
    functions: {
      openExplorerLink: {
        description: "Open a Solana explorer page for a cited transaction or account.",
        parameters: { type: "object", properties: { url: { type: "string", format: "uri", pattern: "^https://(explorer\\.solana\\.com|solscan\\.io)/" } }, required: ["url"], additionalProperties: false },
        returnType: "void",
        allowedCallers: "rendererOnly",
        requiresUserActivation: true,
      },
      verifyReceipt: {
        description: "Check a payment receipt's signature in the browser.",
        parameters: { type: "object", properties: { receipt: bound("/payments") }, required: ["receipt"], additionalProperties: false },
        returnType: "boolean",
        allowedCallers: "rendererOnly",
      },
    },
    $defs: { anyComponent: { oneOf: (Object.keys(components) as ComponentName[]).map((n) => ({ $ref: `#/components/${n}` })), discriminator: { propertyName: "component" } } },
  };
}
