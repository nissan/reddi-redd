/**
 * The brief at a glance: visuals composed into the finished brief as an A2UI step.
 *
 * The page's brief is one DueDiligenceBrief component. This step gives it child components in two
 * slots: `glance` (after the result card, before "In short") and `visuals` (at the top of each
 * specialist's section). A model may compose the layout from the catalog; fixed rules compose
 * one for any brief. Either way every figure is a binding to a stored observation, the server
 * validates the spec against the catalog and the brief's data model, and Text is claim-checked,
 * so a visual can never show a figure the evidence does not support.
 *
 * Pure: the model call lives in lib/server/glance.ts.
 */
import type { BriefView } from "../view.ts";
import { COMPONENTS, dataModelOf, validate, type Component } from "./catalog.ts";
import { checkProse } from "./check.ts";

export type GlanceSource = "model" | "rules";

/** A composed brief as stored with the run, so a reopened run shows the same view without a model call. */
export interface GlanceSpec {
  source: GlanceSource;
  model?: string;
  /** Why the model's layout was not used, when it was not. */
  fallbackReason?: string;
  /** True while a just-finished run's model layout is still being composed; the rule layout shows meanwhile. */
  pending?: boolean;
  components: Component[];
}

type Key = "market" | "liquidity" | "safety";
const KEYS: Key[] = ["market", "liquidity", "safety"];
const p = (path: string) => ({ "@path": path });
const obs = (id: string) => p(`/observations/${id}`);

/** IDs of observations with this metric that the brief actually has a value for, in brief order. */
function byMetric(view: BriefView, metric: string): string[] {
  return Object.values(view.observations)
    .filter((o) => o.metric === metric && o.coverage === "present")
    .map((o) => o.id);
}
const first = (view: BriefView, metric: string) => byMetric(view, metric)[0];

/** Fixed-rule visuals: whatever of these the brief has data for. Valid for any finished brief. */
export function ruleGlance(view: BriefView): Component[] {
  const parts: Component[] = [];
  const glance: string[] = [];
  const visuals: Partial<Record<Key, string[]>> = {};
  const add = (c: Component, where: Key | "glance") => {
    parts.push(c);
    if (where === "glance") glance.push(c.id);
    else (visuals[where] ??= []).push(c.id);
  };

  // At a glance: one picture per answer.
  const price = first(view, "price");
  const headline = ["price", "market_cap", "volume_24h", "price_change_24h"].map((m) => first(view, m)).filter(Boolean) as string[];
  if (headline.length) add({ id: "g_market", component: "FigureTiles", items: headline.slice(0, 4).map(obs) } as Component, "glance");
  const pools = byMetric(view, "pool_reserve");
  const total = first(view, "returned_pools_reserve_total");
  if (pools.length) add({ id: "g_pools", component: "PoolBars", items: pools.slice(0, 5).map(obs), ...(total ? { total: obs(total) } : {}) } as unknown as Component, "glance");
  const top10 = first(view, "top10_holder_share");
  const largest = first(view, "largest_holder_share");
  const holders = first(view, "holder_count");
  if (top10) add({ id: "g_holders", component: "HolderConcentration", top10: obs(top10), ...(largest ? { largest: obs(largest) } : {}), ...(holders ? { holders: obs(holders) } : {}) } as Component, "glance");

  // Market: the aggregate price against the deepest pool's price.
  const poolPrice = first(view, "pool_price");
  const marketRows = [price, poolPrice, first(view, "price_change_24h"), first(view, "pool_price_change_24h")].filter(Boolean) as string[];
  if (poolPrice && marketRows.length >= 2) add({ id: "v_market", component: "FigureTiles", items: marketRows.slice(0, 4).map(obs) } as Component, "market");

  // Liquidity: every returned pool, largest first as the brief lists them.
  if (pools.length > 5) add({ id: "v_pools", component: "PoolBars", items: pools.slice(0, 12).map(obs), ...(total ? { total: obs(total) } : {}) } as unknown as Component, "liquidity");

  // Safety: authorities as checks, then the indicator score with its caveat.
  const auth = ["mint_authority", "freeze_authority"].map((m) => first(view, m)).filter(Boolean) as string[];
  if (auth.length) add({ id: "v_auth", component: "AuthorityChecks", items: auth.map(obs) } as unknown as Component, "safety");
  const score = byMetric(view, "gt_score").find((id) => view.observations[id]?.unit === "score/100");
  if (score) add({ id: "v_score", component: "ScoreGauge", score: obs(score), label: "GeckoTerminal indicator" } as unknown as Component, "safety");

  return [root(glance, visuals), ...parts];
}

function root(glance: string[], visuals: Partial<Record<Key, string[]>>): Component {
  const slots = Object.fromEntries(KEYS.filter((k) => visuals[k]?.length).map((k) => [k, visuals[k]]));
  return {
    id: "root",
    component: "DueDiligenceBrief",
    asset: p("/asset"),
    ...(glance.length ? { glance } : {}),
    ...(Object.keys(slots).length ? { visuals: slots } : {}),
  } as unknown as Component;
}

/** Components a composer may place in the slots: visuals and short prose, not whole answers or payments. */
export const GLANCE_COMPONENTS = ["Row", "Column", "Text", "FigureTiles", "ResultHero", "StepTable", "CitationChip", "HolderConcentration", "PoolBars", "AuthorityChecks", "ScoreGauge"].filter(
  (n) => n in COMPONENTS,
);

/** Instructions for a model that composes the visuals for one brief. */
export function glancePrompt(view: BriefView): string {
  const catalog = GLANCE_COMPONENTS.map((n) => `- ${n} {${COMPONENTS[n as keyof typeof COMPONENTS]!.signature}}: ${COMPONENTS[n as keyof typeof COMPONENTS]!.description}`).join("\n");
  const facts = Object.values(view.observations)
    .filter((o) => o.coverage === "present")
    .map((o) => `${o.id}: ${o.metric.replace(/_/g, " ")} = ${o.readable}${o.unit ? ` [${o.unit}]` : ""}${o.note ? ` (${o.note})` : ""}`)
    .join("\n");
  const answers = view.answers.map((a) => `${a.key}: ${a.status.toUpperCase()}: ${a.headline}`).join("\n");
  return [
    `You lay out visuals for a finished due-diligence brief on ${view.asset.name} (${view.asset.symbol}). Readers find its text too dense; pick the pictures that make each answer obvious at a glance.`,
    `Reply with JSON only: {"components": [...]}, a flat list of A2UI 1.0 components, each {"id", "component", ...props}. The component with id "root" must be {"id":"root","component":"DueDiligenceBrief","asset":{"@path":"/asset"},"glance":[ids],"visuals":{"market":[ids],"liquidity":[ids],"safety":[ids]}}. "glance" shows 2-4 components before the summary, one picture per answer. Each "visuals" list shows 1-3 components at the top of that answer's section. Any slot may be left out.`,
    `Rules: bind every figure with {"@path": "/observations/<ID>"}; never write a number into a component. Use only IDs listed below. Prefer pictures to Text; if you add Text, keep it to one sentence and cite any number as [ID] in that sentence. Pick components that fit the data: PoolBars for pool reserves, HolderConcentration for holder shares, AuthorityChecks for mint and freeze authority, ScoreGauge only for a score/100 observation, FigureTiles for a few headline figures. Use at most 12 components besides root.`,
    `Components:\n${catalog}`,
    `The brief's answers (fixed by rules; your visuals should explain them, not contradict them):\n${answers}`,
    `Observations:\n${facts}`,
  ].join("\n\n");
}

/** Check a composed layout: catalog and data model, a DueDiligenceBrief root, and the claim rule on prose. */
export function checkGlance(raw: unknown, view: BriefView): { ok: true; components: Component[] } | { ok: false; reasons: string[] } {
  const model = dataModelOf(view);
  const v = validate(raw, model);
  if (!v.ok) return v;
  const reasons: string[] = [];
  // Only Text is claim-checked here, so every other written field must hold no number at all:
  // the page renders with the catalog's strict check, which rejects the whole layout for one
  // number outside a citation (a ResultHero status "24h change -1.92%" dropped every visual, #117).
  const textIds = new Set(v.components.filter((c) => c.component === "Text").map((c) => c.id));
  const strict = validate(raw, model, { textNumbers: "reject" });
  if (!strict.ok) for (const i of strict.issues ?? []) if (!textIds.has(i.path.split(".")[0]!)) reasons.push(`${i.path}: ${i.message}`);
  const top = v.components.find((c) => c.id === "root");
  if (!top || top.component !== "DueDiligenceBrief") reasons.push("root: must be the DueDiligenceBrief");
  const allowed = new Set(["DueDiligenceBrief", ...GLANCE_COMPONENTS]);
  for (const c of v.components) if (!allowed.has(c.component)) reasons.push(`${c.id}: ${c.component} is not a visual this step may place`);
  for (const c of v.components) if (c.component === "Text") reasons.push(...checkProse((c as { text: string }).text, view).map((r) => `${c.id}: ${r}`));
  return reasons.length ? { ok: false, reasons } : v;
}

/** The standard brief with no visuals: what older clients and a failed check fall back to. */
export const PLAIN_BRIEF: Component[] = [{ id: "root", component: "DueDiligenceBrief", asset: p("/asset") } as Component];
