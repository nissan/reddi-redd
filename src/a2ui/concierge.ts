/**
 * Ask the brief (#82): turn a question about a finished brief into an answer made of
 * catalog components, either composed by a model or by fixed rules.
 *
 * Pure: the model call itself lives in lib/server/concierge.ts.
 */
import type { BriefView, ViewObservation } from "../view.ts";
import { POST_QUANTUM_FRAMING, POST_QUANTUM_ROLE } from "../postQuantumText.ts";
import { COMPONENTS, dataModelOf, toMessages, validate, type A2uiMessage, type Component, type DataModel } from "./catalog.ts";
import { checkProse } from "./check.ts";

export interface ConciergeAnswer {
  source: "model" | "rules";
  /** Why the model's answer was not used, when it was not. */
  fallbackReason?: string;
  model?: string;
  /** Set when the concierge declined (#136): one sentence on what data the brief lacks. */
  declined?: string;
  /** Questions this brief can answer, offered after a decline. Each one is in scope. */
  followUps?: string[];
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

export type Topic = "cost" | "safety" | "liquidity" | "market" | "evidence" | "overview";
type Role = "market" | "liquidity" | "safety" | "post-quantum";
const ANSWER_ROLES = new Set<string>(["market", "liquidity", "safety"]);

/** Presets that open one specialist's whole section from the stored run (#136 follow-up). */
export const DEEPER: Array<{ role: Role; question: string }> = [
  { role: "market", question: "Go deeper on market" },
  { role: "liquidity", question: "Go deeper on liquidity" },
  { role: "safety", question: "Go deeper on safety" },
  // Offered only on briefs that have this section (#142).
  { role: "post-quantum", question: "Go deeper on post-quantum exposure" },
];
const DEEPER_ASK = /deeper|more detail|in detail|dive|elaborat|expand on|everything|tell me more|more about|full (section|findings)/;
const ROLE_WORDS: Array<[Role, RegExp]> = [
  ["post-quantum", /quantum|ed25519|key exposure/],
  ["safety", /safe|mint|freeze|holder|authority|control|keys?\b/],
  ["liquidity", /liquid|pool|reserve|depth|exit/],
  ["market", /market|volume|price|cap\b|trad/],
];

/** The specialist role a "go deeper" question names, if it is one. */
export function deeperRole(question: string): Role | undefined {
  const q = question.toLowerCase();
  if (!DEEPER_ASK.test(q)) return undefined;
  return ROLE_WORDS.find(([, re]) => re.test(q))?.[0];
}

/** What each in-scope topic looks like. First match wins, in this order. */
const TOPICS: Array<[Topic, RegExp]> = [
  ["cost", /cost|pay|paid|charge|receipt|usdc|price of the brief|budget|who was/],
  ["safety", /safe|mint|freeze|holder|concentrat|dominat|rug|authority|control|keys?\b/],
  ["liquidity", /liquid|exit|pool|reserve|depth|sell/],
  ["market", /market|volume|real|price|cap\b|trad/],
  ["evidence", /evidence|source|proof|where.*from|citation|observ|verif/],
  ["overview", /summar|overview|overall|tl;?dr|verdict|key (points|risks)|risk|(this|the) brief|explain|status/],
];

/**
 * Questions the brief's evidence cannot support (#136). A brief holds CoinGecko and on-chain
 * evidence about one mint at one moment: no search of other tokens, no forecasts, no advice,
 * no news or social data. These are declined before any model call.
 */
const OUT_OF_SCOPE: Array<{ pattern: RegExp; missing: (v: BriefView) => string; suggest: string[] }> = [
  {
    pattern: /fake|scam|look.?alike|impersonat|copy.?cat|clone|counterfeit|spoof|similar (token|coin)s?|other (token|coin)s?|(token|coin)s? (like|similar)|same (name|ticker|symbol)|imitat|phish/,
    missing: (v) => `This brief holds evidence about the one mint it was run on. It did not search for other tokens that share the name or ticker ${v.asset.symbol}, so it cannot say which ones imitate it.`,
    suggest: ["Who controls the mint and freeze keys?", "How concentrated are the holders?", "Show me the evidence for the market answer"],
  },
  {
    pattern: /predict|forecast|price target|go(ing)? (up|down)|\bmoon|pump|dump|will (it|the price|this|the token)|next (day|week|month|year)|in the future/,
    missing: () => "This brief records what CoinGecko reported when it ran. It makes no forecasts, so it cannot say where the price goes next.",
    suggest: ["Is the trading volume real?", "Is there enough exit liquidity?", "Show me the evidence for the market answer"],
  },
  {
    pattern: /should i|\bbuy\b|invest|worth (it|buying|holding)|financial advice|\bape\b|good (bet|deal)/,
    missing: () => "This brief checks evidence against fixed rules. It does not give buy, sell or hold advice.",
    suggest: ["Why is safety marked caution?", "Is there enough exit liquidity?", "Summarise this brief"],
  },
  {
    pattern: /news|\bteam\b|founder|roadmap|twitter|tweet|discord|telegram|community|sentiment|partnership|whitepaper|\bdevs?\b|developers?\b|announce/,
    missing: () => "This brief holds market, pool and on-chain token data from CoinGecko. It has no news, team or social data.",
    suggest: ["Summarise this brief", "Who controls the mint and freeze keys?", "Show me the evidence for the market answer"],
  },
  {
    pattern: /versus|\bvs\.?\b|better than|bitcoin|ethereum|\bbtc\b|\beth\b|other chains?/,
    missing: (v) => `This brief covers ${v.asset.name} on Solana only. It holds no figures for other assets or chains to compare against.`,
    suggest: ["Summarise this brief", "Is the trading volume real?", "Is there enough exit liquidity?"],
  },
];

const ANY_TOPIC_MISSING = "This question does not match any of the market, liquidity, safety, cost or evidence data this brief holds.";

export type Scope = { kind: "deeper"; role: Role } | { kind: "topic"; topic: Topic } | { kind: "out"; missing: string; followUps: string[] } | { kind: "unknown"; missing: string; followUps: string[] };

/** Up to four answerable questions: the given ones first, then the standard suggestions. */
export function followUpsFor(question: string, first: string[] = []): string[] {
  const asked = question.trim().toLowerCase();
  return [...new Set([...first, ...SUGGESTED])].filter((q) => q.toLowerCase() !== asked).slice(0, 4);
}

/** Can this brief answer the question, and from which part of it? Out-of-scope patterns win. */
export function scopeOf(question: string, view: BriefView): Scope {
  const q = question.toLowerCase();
  const out = OUT_OF_SCOPE.find((o) => o.pattern.test(q));
  if (out) return { kind: "out", missing: out.missing(view), followUps: followUpsFor(question, out.suggest) };
  const role = deeperRole(question);
  if (role && view.sections.some((x) => x.role === role)) return { kind: "deeper", role };
  const topic = TOPICS.find(([, re]) => re.test(q));
  return topic ? { kind: "topic", topic: topic[0] } : { kind: "unknown", missing: ANY_TOPIC_MISSING, followUps: followUpsFor(question) };
}

/** The plain decline: no figures, no verdicts, only what is missing and an offer. */
export function declineComponents(missing: string): Component[] {
  const body: Component[] = [
    { id: "msg", component: "Text", text: "I don't have the confidence to answer that from this brief." },
    { id: "why", component: "Text", text: missing },
    { id: "offer", component: "Text", variant: "caption", text: "Try one of the questions below instead. Each answer shows the figures it rests on." },
  ];
  return [{ id: "root", component: "Column", children: body.map((c) => c.id) }, ...body];
}

/**
 * Go deeper on one specialist (#136 follow-up), from the stored run only: no specialist is
 * re-hired. Every sentence it wrote with its check result (passed and caught), then the
 * figures it was given but did not mention.
 */
/** A row label: the pool's name for pool figures (from the observation's note), else the metric. */
function labelOf(o: { metric: string; note?: string }): string {
  const metric = o.metric.replace(/_/g, " ");
  const note = o.note?.trim();
  if (!note || !o.metric.startsWith("pool_")) return metric;
  const after = note.includes(":") ? note.slice(note.indexOf(":") + 1) : note;
  const pool = after.split(/[,.](?:\s|$)/)[0]!.trim();
  const label = pool ? `${metric}, ${pool}` : metric;
  // The catalog caps a row label at 80 characters; a long pool note must not void the whole answer.
  return label.length > 80 ? `${label.slice(0, 79)}…` : label;
}

/** The #111 evidence the post-quantum section draws on (same pattern as src/postQuantum.ts). */
const PQ_METRIC = /^(control_|pq_|multisig_threshold$|team_pq_plan$|team_channels$|cg_pq_)/;
const MAX_TEXT = 690;

/** A Text that quotes a stored observation's note, cited by its ID, within the catalog's length. */
function noteText(id: string, o: ViewObservation | undefined, lead = ""): Component | null {
  const note = o?.note?.trim();
  if (!o || !note) return null;
  const cite = ` [${o.id}]`;
  const body = `${lead}${note}`;
  const text = body.length + cite.length > MAX_TEXT ? `${body.slice(0, MAX_TEXT - cite.length - 1).replace(/\s+\S*$/, "")}…${cite}` : `${body}${cite}`;
  return { id, component: "Text", text };
}

/** Plain labels for the post-quantum figures (the catalog's tiles would show the raw metric name). */
const PQ_LABELS: Record<string, string> = {
  pq_exposed_keys: "Ed25519 wallet keys that can exercise this token's own controls",
  pq_min_forged_keys: "Fewest Ed25519 signatures to exercise one of its controls",
  pq_verifiers_live: "Post-quantum signature verifiers live on Solana mainnet",
  team_pq_plan: "The issuer's published post-quantum plan",
  pq_exposed_keys_programs: "Wallet keys behind the programs it depends on (systemic)",
  pq_min_forged_keys_programs: "Fewest signatures to upgrade one of those programs",
  multisig_threshold: "Multisig signatures required",
  cg_pq_news: "CoinGecko News on this coin mentioning post-quantum",
  cg_pq_insights: "CoinGecko Insights on this coin mentioning post-quantum",
  cg_pq_news_solana: "CoinGecko News on Solana mentioning post-quantum",
};

/** A control row's label: the note's lead ("Mint authority (can create tokens)"), else the metric. */
function controlLabel(o: ViewObservation): string {
  const lead = /^([^.(]+\([^)]*\))/.exec(o.note ?? "")?.[1]?.trim();
  const label = lead ?? o.metric.replace(/^control_/, "").replace(/_/g, " ");
  return label.length > 80 ? `${label.slice(0, 79)}…` : label;
}

/**
 * Go deeper on post-quantum exposure (#142, the demo's deep dive): everything the run's key trace,
 * verifier register, team-plan register and CoinGecko News/Insights recorded, laid out so a reader
 * can see what a broken Ed25519 would reach, who signs for each control, and what the issuer and
 * the network plan. Built from stored observations only; every quoted note carries its ID.
 */
function postQuantumDeeper(view: BriefView): Component[] {
  const obs = Object.values(view.observations).filter((o) => PQ_METRIC.test(o.metric));
  const by = (metric: string) => obs.find((o) => o.metric === metric);
  const out: Component[] = [
    { id: "msg", component: "Text", text: `What a broken Ed25519 signature would reach for ${view.asset.symbol}: who holds each control and how many signatures it would take, the programs it depends on, and what its issuer and the network plan.` },
    { id: "framing", component: "Text", variant: "caption", text: POST_QUANTUM_FRAMING },
  ];
  if (!obs.length) {
    out.push({ id: "audit", component: "SentenceAudit", section: p(`/sections/${POST_QUANTUM_ROLE}`) });
    out.push({ id: "none", component: "Text", variant: "caption", text: "This run did not trace the control keys, so its post-quantum exposure is not determined, not absent." });
    return out;
  }
  const row = (metric: string) => {
    const o = by(metric);
    return o ? [{ label: PQ_LABELS[metric] ?? metric.replace(/_/g, " "), figure: p(`/observations/${o.id}`) }] : [];
  };
  const exposed = by("pq_exposed_keys");
  const fewest = by("pq_min_forged_keys");
  if (exposed) {
    out.push({ id: "hero", component: "ResultHero", figure: p(`/observations/${exposed.id}`), label: PQ_LABELS.pq_exposed_keys!, ...(fewest ? { status: fewest.coverage === "missing" ? `The fewest signatures that would exercise one of them is not determined on this run: the trace could not tell who signs for at least one control [${fewest.id}].` : `Fewest Ed25519 signatures that would exercise one of them: [${fewest.id}]` } : {}) });
  }
  out.push(...deeperVisuals(POST_QUANTUM_ROLE, view));
  const glance = ["pq_verifiers_live", "team_pq_plan", "pq_exposed_keys_programs", "pq_min_forged_keys_programs"].flatMap(row);
  if (glance.length) out.push({ id: "glance", component: "StepTable", title: "At a glance", rows: glance });

  // Each control, followed by the multisig behind it when one signs for it (matched by address).
  // control_account rows (a multisig's owner program) add nothing a reader can act on.
  const controls = obs.filter((o) => o.metric.startsWith("control_") && o.metric !== "control_account");
  const multisigs = obs.filter((o) => o.metric === "multisig_threshold");
  const addressOf = (o: ViewObservation) => o.exact.split(" ")[0]!;
  const rows = controls.flatMap((o) => {
    const ms = multisigs.find((m) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addressOf(o)) && (m.note ?? "").includes(addressOf(o)));
    const of = ms && /(\d+ of \d+ signers)/.exec(ms.note ?? "")?.[1];
    return [
      { label: controlLabel(o), figure: p(`/observations/${o.id}`) },
      ...(ms ? [{ label: `↳ Multisig signatures needed${of ? ` (${of})` : ""}`, figure: p(`/observations/${ms.id}`) }] : []),
    ];
  });
  if (rows.length) {
    out.push({ id: "controls", component: "StepTable", title: "Who can change this token, and who signs", rows: rows.slice(0, 12) });
    // The controls a key could actually exercise come first; "not set" ones say so in the table.
    const live = controls.filter((o) => !/^none\b/.test(o.exact));
    live.slice(0, 3).forEach((o, i) => {
      const t = noteText(`control_${i}`, o);
      if (t) out.push(t);
    });
  }
  const programsNote = noteText("programs_note", by("pq_exposed_keys_programs"), "The programs it depends on: ");
  if (programsNote) out.push(programsNote);
  const plan = by("team_pq_plan");
  if (plan || by("pq_verifiers_live")) {
    out.push({ id: "h_plans", component: "Text", variant: "heading", text: "Plans to move to post-quantum keys" });
    for (const [id, o] of [["plan", plan], ["channels", by("team_channels")], ["verifiers", by("pq_verifiers_live")]] as const) {
      const t = noteText(id, o);
      if (t) out.push(t);
    }
  }
  const news = ["cg_pq_news", "cg_pq_insights", "cg_pq_news_solana"].flatMap(row);
  if (news.length) {
    out.push({ id: "news", component: "StepTable", title: "What CoinGecko News and Insights say", rows: news });
    // Quote the article notes only when an article was found: a "0 of" note adds nothing to the tile.
    for (const [id, o] of [["news_coin", by("cg_pq_news")], ["news_network", by("cg_pq_news_solana")]] as const) {
      if (o && !/^0\b/.test(o.exact)) {
        const t = noteText(id, o);
        if (t) out.push(t);
      }
    }
  }
  out.push({ id: "h_audit", component: "Text", variant: "heading", text: "What the brief says, sentence by sentence" });
  out.push({ id: "audit", component: "SentenceAudit", section: p(`/sections/${POST_QUANTUM_ROLE}`) });
  const more = followUpParts(POST_QUANTUM_ROLE, view);
  out.push(...more);
  out.push({ id: "note", component: "Text", variant: "caption", text: `${more.length ? PAID_NOTE : STORED_NOTE} Tap a figure to see the account it was read from.` });
  // The catalog caps a surface at 24 components, the root Column included: drop quoted notes first.
  while (out.length > 23) {
    let i = -1;
    out.forEach((c, j) => { if (c.component === "Text" && !c.variant && c.id !== "msg") i = j; });
    if (i < 0) break;
    out.splice(i, 1);
  }
  return out;
}

/** IDs of observations with this metric that hold a value, in brief order. */
function present(view: BriefView, metric: string, unit?: string): string[] {
  return Object.values(view.observations).filter((o) => o.metric === metric && o.coverage === "present" && (!unit || o.unit === unit)).map((o) => o.id);
}
const obsRef = (id: string) => p(`/observations/${id}`);

/**
 * The pictures a Go deeper answer opens with (#151): the catalog's visual components, bound to
 * the stored observations of that section, so a reader sees the shape of the evidence before the
 * sentences. Only what the brief has a value for is drawn; a section with nothing to draw gets none.
 */
export function deeperVisuals(role: Role, view: BriefView): Component[] {
  const one = (metric: string, unit?: string) => present(view, metric, unit)[0];
  const some = (metrics: string[]) => metrics.map((m) => one(m)).filter((x): x is string => Boolean(x));
  const out: Component[] = [];
  if (role === "market") {
    const price = one("price", "USD");
    const trend = some(["price_30d_start", "price_30d_end"]);
    if (price) out.push({ id: "v_hero", component: "ResultHero", figure: obsRef(price), label: "Price on CoinGecko", ...(trend.length === 2 ? { trend: trend.map(obsRef) } : {}) } as Component);
    const tiles = some(["market_cap", "volume_24h", "price_change_24h", "fully_diluted_valuation"]);
    if (tiles.length) out.push({ id: "v_tiles", component: "FigureTiles", items: tiles.slice(0, 4).map(obsRef) } as Component);
    // Each CoinGecko figure against an independent source (#99): how far apart they are.
    const drift = Object.values(view.observations).filter((o) => o.id.startsWith("M") && /_drift_vs_/.test(o.metric) && o.coverage === "present").slice(0, 8);
    if (drift.length) out.push({ id: "v_drift", component: "StepTable", title: "How far each figure is from an independent source", rows: drift.map((o) => ({ label: driftLabel(o.metric), figure: obsRef(o.id) })) } as Component);
  } else if (role === "liquidity") {
    const pools = present(view, "pool_reserve", "USD").slice(0, 12);
    const total = one("returned_pools_reserve_total", "USD");
    if (pools.length) out.push({ id: "v_pools", component: "PoolBars", items: pools.map(obsRef), ...(total ? { total: obsRef(total) } : {}) } as unknown as Component);
    const flow = some(["pool_volume_24h", "pool_buys_24h", "pool_sells_24h", "pool_unique_traders_24h"]);
    if (flow.length) out.push({ id: "v_flow", component: "FigureTiles", items: flow.slice(0, 4).map(obsRef) } as Component);
  } else if (role === "safety") {
    const auth = some(["mint_authority", "freeze_authority", "onchain_mint_authority", "onchain_freeze_authority"]).filter((id) => view.observations[id]?.unit === "authority");
    if (auth.length) out.push({ id: "v_auth", component: "AuthorityChecks", items: auth.slice(0, 4).map(obsRef) } as unknown as Component);
    const top10 = one("top10_holder_share");
    const largest = one("largest_holder_share");
    const holders = one("holder_count");
    if (top10) out.push({ id: "v_holders", component: "HolderConcentration", top10: obsRef(top10), ...(largest ? { largest: obsRef(largest) } : {}), ...(holders ? { holders: obsRef(holders) } : {}) } as Component);
    const score = one("gt_score", "score/100");
    if (score) out.push({ id: "v_score", component: "ScoreGauge", score: obsRef(score), label: "GeckoTerminal indicator, not a verdict" } as unknown as Component);
  } else if (role === POST_QUANTUM_ROLE) {
    // Who holds each control, as the same checks the Safety answer uses: "not set" reads as renounced.
    const controls = some(["control_mint_authority", "control_freeze_authority", "control_metadata_update_authority", "control_program_upgrade_authority"]).filter((id) => view.observations[id]?.unit === "authority");
    if (controls.length) out.push({ id: "v_controls", component: "AuthorityChecks", items: controls.slice(0, 4).map(obsRef) } as unknown as Component);
  }
  return out;
}

/** "volume_24h_drift_vs_dexscreener" -> "24h volume vs DEX Screener". */
function driftLabel(metric: string): string {
  const [what, source] = metric.split("_drift_vs_");
  const names: Record<string, string> = { jupiter: "Jupiter", dexscreener: "DEX Screener", solana_rpc: "Solana RPC", independent: "independent sources", jupiter_tokens: "Jupiter Tokens", coingecko: "CoinGecko" };
  const thing = (what ?? metric).replace(/^volume_24h$/, "24h volume").replace(/^price_change_24h$/, "24h price change").replace(/_/g, " ");
  return `${thing[0]!.toUpperCase()}${thing.slice(1)} vs ${names[source ?? ""] ?? (source ?? "").replace(/_/g, " ")}`;
}

/** Paid follow-ups on this topic (#144), each as its own audited section, newest last; the last three fit a surface. */
function followUpParts(role: Role, view: BriefView): Component[] {
  const re = new RegExp(`^${role}-deeper-(\\d+)$`);
  return view.sections.flatMap((s) => {
    const m = re.exec(s.role);
    if (!m) return [];
    return [
      { id: `h_more_${m[1]}`, component: "Text", variant: "heading", text: `Paid follow-up ${m[1]}: new findings, each checked like the brief's` } as Component,
      { id: `more_${m[1]}`, component: "SentenceAudit", section: p(`/sections/${s.role}`) } as Component,
    ];
  }).slice(-6);
}

const STORED_NOTE = "Read from the stored run: no specialist was hired again and nothing was paid.";
const PAID_NOTE = "The brief's own sentences are read from the stored run; each paid follow-up was a new call to the specialist, paid from this brief's Budget against a signed receipt.";

function deeperAnswer(role: Role, view: BriefView): Component[] {
  if (role === POST_QUANTUM_ROLE) return postQuantumDeeper(view);
  const section = view.sections.find((x) => x.role === role)!;
  const cited = new Set(section.sentences.flatMap((x) => x.ids));
  // Pack observation IDs start with their role's letter (src/packs.ts); other sections have no pack of their own.
  const prefix = ANSWER_ROLES.has(role) ? role[0]!.toUpperCase() : null;
  const visuals = deeperVisuals(role, view);
  // A figure already drawn above is not listed again as "not mentioned".
  const drawn = new Set(JSON.stringify(visuals).match(/\/observations\/([A-Z]\d+)/g)?.map((m) => m.split("/").pop()!) ?? []);
  const unmentioned = Object.values(view.observations).filter((o) => !drawn.has(o.id) && prefix !== null && o.id.startsWith(prefix) && /^[A-Z]\d+$/.test(o.id) && !cited.has(o.id) && !/^unavailable/.test(o.exact) && !(view.sections.some((x) => x.role === POST_QUANTUM_ROLE) && PQ_METRIC.test(o.metric)));
  const out: Component[] = [
    { id: "msg", component: "Text", text: prefix ? `Everything the ${section.title} specialist worked from for this brief: its evidence drawn as pictures, every sentence it wrote checked against that evidence, then the figures it was given but did not mention.` : `Everything this brief says about ${section.title.toLowerCase()}, each sentence checked against its evidence.` },
    ...(ANSWER_ROLES.has(role) && view.answers.some((a) => a.key === role) ? [{ id: "verdict", component: "VerdictCard", answer: p(`/answers/${role}`) } as Component] : []),
    ...visuals,
    { id: "audit", component: "SentenceAudit", section: p(`/sections/${role}`) },
  ];
  // Pools already drawn above are not drawn twice; the rest go in the table below.
  const pools = visuals.some((c) => c.component === "PoolBars") ? [] : unmentioned.filter((o) => o.metric === "pool_reserve" && o.unit === "USD").slice(0, 12);
  if (pools.length) out.push({ id: "pools", component: "PoolBars", items: pools.map((o) => p(`/observations/${o.id}`)) });
  const more = unmentioned.filter((o) => !pools.includes(o)).slice(0, 12);
  if (more.length) out.push({ id: "unmentioned", component: "StepTable", title: "Given to the specialist, not mentioned", rows: more.map((o) => ({ label: labelOf(o), figure: p(`/observations/${o.id}`) })) });
  if (prefix && !pools.length && !more.length) out.push({ id: "all", component: "Text", variant: "caption", text: "It mentioned every figure it was given." });
  const paid = followUpParts(role, view);
  out.push(...paid);
  out.push({ id: "note", component: "Text", variant: "caption", text: `${paid.length ? PAID_NOTE : STORED_NOTE} Tap a figure to see its CoinGecko source.` });
  return out;
}

function topicAnswer(topic: Topic, view: BriefView): Component[] {
  if (topic === "cost") {
    const body: Component[] = [{ id: "msg", component: "Text", text: "Here is what the brief cost and each specialist it paid. Verify any receipt in this browser." }, { id: "cost", component: "CostSummary", cost: p("/cost"), checker: p("/checker") }];
    if (view.payments) body.push({ id: "steps", component: "PaymentSteps", payments: p("/payments") });
    else body.push({ id: "none", component: "Text", variant: "caption", text: "Synthetic run: no specialist was paid." });
    return body;
  }
  if (topic === "safety" || topic === "liquidity" || topic === "market") return answerFor(view, topic);
  if (topic === "evidence") {
    const ids = Object.keys(view.observations).slice(0, 12);
    return [{ id: "msg", component: "Text", text: "Every figure in this brief comes from one of these CoinGecko observations. Open one to see its endpoint, JSON pointer and response digest." }, { id: "list", component: "CitationList", items: ids.map((id) => p(`/observations/${id}`)) }];
  }
  return [
    { id: "msg", component: "Text", text: "Here is the overall picture: the three answers and what the brief cost." },
    ...view.answers.map((a, i): Component => ({ id: `v${i}`, component: "VerdictCard", answer: p(`/answers/${a.key}`) })),
    { id: "cost", component: "CostSummary", cost: p("/cost"), checker: p("/checker") },
  ];
}

/** A fixed-rule reply: an in-scope topic's answer, or a plain decline with answerable follow-ups. */
export function ruleReply(question: string, view: BriefView): { components: Component[]; declined?: string; followUps?: string[] } {
  const scope = scopeOf(question, view);
  if (scope.kind === "out" || scope.kind === "unknown") return { components: declineComponents(scope.missing), declined: scope.missing, followUps: scope.followUps };
  const body = scope.kind === "deeper" ? deeperAnswer(scope.role, view) : topicAnswer(scope.topic, view);
  return { components: [{ id: "root", component: "Column", children: body.map((c) => c.id) }, ...body] };
}

/** A fixed-rule answer's components. Always valid for any finished brief. */
export function ruleAnswer(question: string, view: BriefView): Component[] {
  return ruleReply(question, view).components;
}

/** The model's instructions: the catalog, the brief's facts it may bind to, and the output contract. */
export function modelPrompt(view: BriefView): string {
  const catalog = Object.entries(COMPONENTS).map(([n, c]) => `- ${n} {${c!.signature}}: ${c!.description}`).join("\n");
  const obs = Object.values(view.observations).map((o) => `${o.id}: ${o.metric.replace(/_/g, " ")} = ${o.readable} (exact ${o.exact})`).join("\n");
  const answers = view.answers.map((a) => `${a.key}: ${a.status.toUpperCase()} — ${a.headline}`).join("\n");
  return [
    `You answer questions about a finished due-diligence brief on ${view.asset.name} (${view.asset.symbol}) by composing UI from a fixed component catalog (A2UI 1.0).`,
    "Reply with JSON only: {\"components\": [...]} — a flat list, each {\"id\", \"component\", ...props}. One component must have id \"root\" and be a Column whose children list the other ids in order.",
    `Rules: bind every figure with {"@path": ...}; never put a number into a component except Text. Prefer to show figures with FigureTiles, CostSummary or PaymentSteps and keep Text to words. If a Text sentence states any number (counts and ranks included), it must equal an observation whose ID is in square brackets in that same sentence, e.g. "The brief cost ${view.cost.totalUsdc} USDC [C1]." Cite costs as [C1] (total), [C2] (specialists), [C3] (data). Keep Text under 3 sentences. Use 2-5 components. Do not invent IDs.`,
    `If the question needs data that is not in the observations, costs or answers below (for example other or lookalike tokens, forecasts, buy or sell advice, news, team or social data), do not guess and do not show a general overview. Reply {"decline": "<one sentence, no numbers, naming the data this brief lacks>"} instead.`,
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

/** The model's decline reason, when it chose to decline (#136). */
export function parseDecline(text: string): string | undefined {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1]! : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const d = (JSON.parse(body.slice(start, end + 1)) as { decline?: unknown }).decline;
    return typeof d === "string" && d.trim() ? d.trim() : undefined;
  } catch {
    return undefined;
  }
}

/** A model's decline reason, kept only if it is short and states no figure. */
export function declineReason(reason: string, view: BriefView): string {
  return reason.length <= 300 && checkProse(reason, view).length === 0 && !/\d/.test(reason) ? reason : ANY_TOPIC_MISSING;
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
  return { ...meta, messages: toMessages(surfaceId, components, dataModelOf(view), { question, source: meta.source, ...(meta.model ? { model: meta.model } : {}), ...(meta.fallbackReason ? { fallbackReason: meta.fallbackReason } : {}), ...(meta.declined ? { declined: meta.declined, followUps: meta.followUps ?? [] } : {}) }) };
}
