/**
 * Ask the brief (#82): turn a question about a finished brief into an answer made of
 * catalog components, either composed by a model or by fixed rules.
 *
 * Pure: the model call itself lives in lib/server/concierge.ts.
 */
import type { BriefView } from "../view.ts";
import { COMPONENTS, dataModelOf, toMessages, validate, type A2uiMessage, type Component, type DataModel } from "./catalog.ts";
import { checkProse } from "./check.ts";

export interface ConciergeAnswer {
  source: "model" | "rules";
  /** Why the model's answer was not used, when it was not. */
  fallbackReason?: string;
  model?: string;
  messages: A2uiMessage[];
}

export const SUGGESTED = [
  "Why is safety marked caution?",
  "Is there enough exit liquidity?",
  "What did this brief cost and who was paid?",
  "Show me the evidence for the market answer",
];

const p = (path: string) => ({ "@path": path });

function answerFor(view: BriefView, key: "market" | "liquidity" | "safety"): Component[] {
  const a = view.answers.find((x) => x.key === key);
  if (!a) return [{ id: "msg", component: "Text", text: `This brief has no ${key} answer.` }];
  const flagged = a.points.filter((pt) => pt.flag).flatMap((pt) => pt.ids);
  const ids = [...new Set([...flagged, ...a.points.flatMap((pt) => pt.ids)])].filter((id) => view.observations[id]).slice(0, 4);
  const lead =
    a.status === "clear"
      ? `${a.question} Yes by the brief's fixed rules: every cited figure is within its threshold.`
      : a.status === "caution"
        ? `${a.question} The rules mark it caution because of the flagged points below.`
        : `${a.question} Unknown: CoinGecko did not return enough to decide.`;
  const out: Component[] = [
    { id: "msg", component: "Text", text: lead },
    { id: "verdict", component: "VerdictCard", answer: p(`/answers/${key}`) },
  ];
  if (ids.length) out.push({ id: "figures", component: "FigureTiles", items: ids.map((id) => p(`/observations/${id}`)) });
  out.push({ id: "note", component: "Text", variant: "caption", text: "Status comes from fixed rules over the cited CoinGecko figures, not from a model. Tap a figure in the brief to audit it." });
  return out;
}

/** A fixed-rule answer: picks components by keywords. Always valid for any finished brief. */
export function ruleAnswer(question: string, view: BriefView): Component[] {
  const q = question.toLowerCase();
  let body: Component[];
  if (/cost|pay|paid|charge|receipt|usdc|price of the brief|budget|who was/.test(q)) {
    body = [{ id: "msg", component: "Text", text: "Here is what the brief cost and each specialist it paid. Verify any receipt in this browser." }, { id: "cost", component: "CostSummary", cost: p("/cost"), checker: p("/checker") }];
    if (view.payments) body.push({ id: "steps", component: "PaymentSteps", payments: p("/payments") });
    else body.push({ id: "none", component: "Text", variant: "caption", text: "Synthetic run: no specialist was paid." });
  } else if (/safe|mint|freeze|holder|concentrat|dominat|rug|authority/.test(q)) body = answerFor(view, "safety");
  else if (/liquid|exit|pool|reserve|depth|sell/.test(q)) body = answerFor(view, "liquidity");
  else if (/market|volume|real|price|cap/.test(q)) body = answerFor(view, "market");
  else if (/evidence|source|proof|where.*from|citation|observ/.test(q)) {
    const ids = Object.keys(view.observations).slice(0, 12);
    body = [{ id: "msg", component: "Text", text: "Every figure in this brief comes from one of these CoinGecko observations. Open one to see its endpoint, JSON pointer and response digest." }, { id: "list", component: "CitationList", items: ids.map((id) => p(`/observations/${id}`)) }];
  } else {
    body = [
      { id: "msg", component: "Text", text: "I can explain the three answers, show the evidence behind any figure, or break down what the brief cost. Here is the overall picture." },
      ...view.answers.map((a, i): Component => ({ id: `v${i}`, component: "VerdictCard", answer: p(`/answers/${a.key}`) })),
      { id: "cost", component: "CostSummary", cost: p("/cost"), checker: p("/checker") },
    ];
  }
  return [{ id: "root", component: "Column", children: body.map((c) => c.id) }, ...body];
}

/** The model's instructions: the catalog, the brief's facts it may bind to, and the output contract. */
export function modelPrompt(view: BriefView): string {
  const catalog = Object.entries(COMPONENTS).map(([n, c]) => `- ${n}: ${c.description} Props: ${Object.entries(c.props).map(([k, v]) => `${k}: ${v}`).join("; ")}`).join("\n");
  const obs = Object.values(view.observations).map((o) => `${o.id}: ${o.metric.replace(/_/g, " ")} = ${o.readable} (exact ${o.exact})`).join("\n");
  const answers = view.answers.map((a) => `${a.key}: ${a.status.toUpperCase()} — ${a.headline}`).join("\n");
  return [
    `You answer questions about a finished due-diligence brief on ${view.asset.name} (${view.asset.symbol}) by composing UI from a fixed component catalog (A2UI 1.0).`,
    "Reply with JSON only: {\"components\": [...]} — a flat list, each {\"id\", \"component\", ...props}. One component must have id \"root\" and be a Column whose children list the other ids in order.",
    `Rules: bind every figure with {"@path": ...}; never put a number into a component except Text. Prefer to show figures with FigureTiles, CostSummary or PaymentSteps and keep Text to words. If a Text sentence states any number (counts and ranks included), it must equal an observation whose ID is in square brackets in that same sentence, e.g. "The brief cost ${view.cost.totalUsdc} USDC [C1]." Cite costs as [C1] (total), [C2] (specialists), [C3] (data). Keep Text under 3 sentences. Use 2-5 components. Do not invent IDs.`,
    `Catalog:\n${catalog}`,
    `Rule-based answers (statuses are fixed, do not contradict them):\n${answers}`,
    `Observations (cite by ID, bind with {"@path": "/observations/<ID>"}):\n${obs}`,
    `Costs: C1 total ${view.cost.totalUsdc} USDC; C2 specialists ${view.cost.specialistsUsdc} USDC; C3 CoinGecko data ${view.cost.dataUsdc} USDC. Payments ${view.payments ? "available at /payments" : "none (synthetic run)"}.`,
  ].join("\n\n");
}

/** The follow-up turn when a model answer fails the checks: the reasons, and one chance to fix them. */
export function repairPrompt(reasons: string[]): string {
  return `Your answer failed these checks:\n${reasons.slice(0, 6).map((r) => `- ${r}`).join("\n")}\nReply again with corrected JSON only. Remove any number you cannot cite with a bracketed ID in the same sentence, or show it with a bound component instead.`;
}

/** Pull the components list out of a model reply that may wrap JSON in prose or fences. */
export function parseModelReply(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const parsed = JSON.parse(body.slice(start, end + 1)) as { components?: unknown };
    return parsed.components;
  } catch {
    return undefined;
  }
}

/** Check a model's components (catalog + data model + prose rule). Returns them or the reasons. */
export function checkModelComponents(raw: unknown, view: BriefView, model: DataModel = dataModelOf(view)): { ok: true; components: Component[] } | { ok: false; reasons: string[] } {
  const v = validate(raw, model);
  if (!v.ok) return v;
  const reasons = v.components.flatMap((c) => (c.component === "Text" ? checkProse(c.text, view).map((r) => `${c.id}: ${r}`) : []));
  return reasons.length ? { ok: false, reasons } : v;
}

/** Wrap components as the A2UI stream, labelled with where they came from. */
export function answerMessages(surfaceId: string, question: string, components: Component[], view: BriefView, meta: Omit<ConciergeAnswer, "messages">): ConciergeAnswer {
  return { ...meta, messages: toMessages(surfaceId, components, dataModelOf(view), { question, source: meta.source, ...(meta.model ? { model: meta.model } : {}), ...(meta.fallbackReason ? { fallbackReason: meta.fallbackReason } : {}) }) };
}
