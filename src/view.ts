/**
 * The finished brief as the web app shows it (#58 readable brief, #42 sentence audit).
 *
 * Built on the server from the stored Brief, as plain JSON, so the page renders
 * it without re-deriving anything: three rule-based answers, readable sentences
 * with their citations and checker result, the cited observations with their
 * exact values, and each specialist's charge with the signed receipt bytes the
 * browser verifies itself.
 */
import { answers, type Answer } from "./answers.ts";
import type { Brief } from "./brief.ts";
import { citedIds, sentences } from "./claims.ts";
import type { Observation } from "./evidence/types.ts";
import { readable, readableText } from "./format.ts";
import { NETWORK_MILESTONES, NETWORK_PLAN_URL, POST_QUANTUM_ROLE, POST_QUANTUM_TITLE } from "./postQuantumText.ts";

// The view's shapes are the shared catalog's (@redditech/reddi-ui, #74 UC-032 step 6), so the
// brief, the concierge and GapWatch read one definition.
import type { BriefView, ViewCharge, ViewClaim, ViewObservation, ViewSection, ViewSentence } from "@redditech/reddi-ui";
export type { BriefView, ViewCharge, ViewClaim, ViewObservation, ViewSection, ViewSentence } from "@redditech/reddi-ui";

const TITLE: Record<string, string> = { market: "Market", liquidity: "Liquidity", safety: "Safety", [POST_QUANTUM_ROLE]: POST_QUANTUM_TITLE };

/** A paid Go deeper follow-up's section (#144), keyed `<topic>-deeper-<n>`. */
function followUpTitle(role: string): string | undefined {
  const m = /^(.+)-deeper-(\d+)$/.exec(role);
  return m && TITLE[m[1]!] ? `${TITLE[m[1]!]}, paid follow-up ${m[2]}` : undefined;
}

/** Micro-units as a 6-decimal string, exactly. */
function micro(n: bigint): string {
  const s = n.toString().padStart(7, "0");
  return `${s.slice(0, -6)}.${s.slice(-6)}`;
}

/** A decimal USDC string to micro-units, rounding any extra decimals half up. */
export function toMicro(decimal: string): bigint {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(decimal.trim());
  if (!m) return 0n;
  const frac = (m[2] ?? "").padEnd(7, "0");
  const units = BigInt(m[1]!) * 1_000_000n + BigInt(frac.slice(0, 6));
  return Number(frac[6]) >= 5 ? units + 1n : units;
}

/** Whether a checker reason names this evidence ID as a whole word (M1 is not M12). IDs come from model output, so no regex. */
function mentions(reason: string, id: string): boolean {
  return reason.split(/[^A-Za-z0-9]+/).includes(id);
}

function viewObservation(o: Observation): ViewObservation {
  const q = Object.entries(o.source.query).map(([k, v]) => `${k}=${v}`).join("&");
  const pay = o.source.payment;
  const cluster = pay && /devnet/.test(pay.network) ? "?cluster=devnet" : "";
  return {
    id: o.id,
    metric: o.metric,
    exact: o.value === null ? `unavailable (${o.coverage})` : `${String(o.value)} ${o.unit}`,
    readable: readable(o.value, o.unit, o.metric),
    unit: o.unit,
    coverage: o.coverage,
    endpoint: o.source.endpoint,
    query: q,
    pointer: o.source.pointer,
    retrievedAt: o.source.retrievedAt,
    ...(o.observedAt ? { observedAt: o.observedAt } : {}),
    digest: o.source.snapshotDigest,
    synthetic: o.source.synthetic,
    ...(o.derivation ? { derivation: `${o.derivation.formula} (${o.derivation.rounding})` } : {}),
    ...(o.note ? { note: o.note } : {}),
    ...(pay
      ? {
          payment: {
            amountUsdc: micro(BigInt(pay.amount)),
            network: pay.network,
            ...(pay.transaction ? { transaction: pay.transaction, explorer: `https://explorer.solana.com/tx/${pay.transaction}${cluster}` } : {}),
          },
        }
      : {}),
  };
}

export function buildView(b: Brief, receipts: Record<number, ViewCharge["receipt"]> = {}): BriefView {
  const obs = new Map<string, Observation>();
  for (const p of b.packs) for (const o of p.observations) obs.set(o.id, o);
  const metricOf = (id: string) => obs.get(id)?.metric ?? "";

  const sections: ViewSection[] = b.sections.map((s) => ({
    role: s.role,
    title: TITLE[s.role] ?? followUpTitle(s.role) ?? s.role,
    passed: s.findings.filter((f) => f.status === "ok").length,
    withheld: s.findings.filter((f) => f.status !== "ok").length,
    sentences: s.findings.map((f) => {
      const ids = [...new Set([...citedIds(f.text), ...f.claims.map((c) => c.observationId)])];
      const claims: ViewClaim[] = f.claims.map((c) => {
        const o = obs.get(c.observationId);
        return {
          id: c.observationId,
          written: `${c.value} ${c.unit}`,
          observed: o ? (o.value === null ? `unavailable (${o.coverage})` : `${String(o.value)} ${o.unit}`) : "no such observation",
          ok: f.status === "ok" || !f.reasons.some((r) => mentions(r, c.observationId)),
        };
      });
      // Only passed sentences are rounded for reading; a withheld one is shown exactly as written.
      const text = f.status === "ok" ? readableText(f.text, f.claims, metricOf) : f.text;
      return {
        text,
        ids,
        status: f.status,
        reasons: f.reasons,
        claims,
        ...(text !== f.text ? { original: f.text } : {}),
      };
    }),
  }));

  let summary: BriefView["summary"];
  if (b.summary) {
    const asSentence = (t: string): ViewSentence => ({ text: t, ids: citedIds(t), status: b.summary!.status, reasons: [], claims: [] });
    summary = {
      status: b.summary.status,
      sentences: b.summary.status === "ok" ? sentences(b.summary.text).map(asSentence) : [],
      openQuestions: b.summary.status === "ok" ? b.summary.openQuestions.map(asSentence) : [],
      reasons: b.summary.reasons,
    };
  }

  const observations: Record<string, ViewObservation> = {};
  for (const o of obs.values()) observations[o.id] = viewObservation(o);

  // Data spend: each x402 purchase once, however many observations it backs.
  const bought = new Map<string, bigint>();
  for (const o of obs.values()) {
    const pay = o.source.payment;
    if (pay) bought.set(pay.transaction ?? o.source.snapshotDigest, BigInt(pay.amount));
  }
  const dataMicro = [...bought.values()].reduce((a, n) => a + n, 0n);

  let payments: BriefView["payments"];
  let specialistsMicro = 0n;
  if (b.payments) {
    const p = b.payments;
    const charges: ViewCharge[] = p.calls.map((c, i) => {
      specialistsMicro += c.status === 200 ? toMicro(c.cost) : 0n;
      const receipt = receipts[i] ?? c.receipt;
      return {
        role: c.role,
        provider: c.provider,
        status: c.status,
        inputTokens: c.inputTokens,
        outputTokens: c.outputTokens,
        costUsdc: c.status === 200 ? micro(toMicro(c.cost)) : "0.000000",
        serverVerified: c.receiptVerified,
        ...(receipt ? { receipt } : {}),
      };
    });
    payments = {
      network: p.network,
      cluster: p.network === "solana-devnet" ? "?cluster=devnet" : "",
      budget: p.budget,
      openSignature: p.openSignature,
      ...(p.closeSignature ? { closeSignature: p.closeSignature } : {}),
      lockedUsdc: micro(BigInt(p.total)),
      currency: p.currency,
      charges,
    };
  }

  const all = sections.flatMap((s) => s.sentences);
  return {
    asset: { name: b.asset.name, symbol: b.asset.symbol, mint: b.asset.mint },
    synthetic: b.synthetic,
    answers: answers(b.packs),
    ...(summary ? { summary } : {}),
    sections,
    observations,
    pools: b.asset.pools.map((p) => ({ name: p.name, dex: p.dex, side: p.side, reserve: p.reserveUsd === null ? "unavailable" : readable(p.reserveUsd, "USD", "reserve") })),
    decisions: b.plan.decisions,
    quoteUsdc: micro(BigInt(Math.round(b.plan.quoteMicro))),
    ...(payments ? { payments } : {}),
    cost: { specialistsUsdc: micro(specialistsMicro), dataUsdc: micro(dataMicro), totalUsdc: micro(specialistsMicro + dataMicro) },
    checker: { passed: all.filter((s) => s.status === "ok").length, withheld: all.filter((s) => s.status !== "ok").length },
  };
}

// ---- Independent cross-check (#99) ----

/** One cross-checked figure as the page shows it. */
export interface CrossCheckRow {
  role: string;
  metric: string;
  /** The CoinGecko observation and, when present, the independent and drift observations. */
  ids: string[];
  pool?: string;
  coingecko: string;
  independent: string;
  source: string;
  drift?: string;
  status: "aligned" | "drift" | "conflict" | "unverified";
  note: string;
}

export interface CrossCheckView {
  rows: CrossCheckRow[];
  tally: Record<CrossCheckRow["status"], number>;
  sources: string[];
  /** Passed findings the Researcher marked medium or low confidence, with why. */
  flagged: Array<{ role: string; text: string; level: "medium" | "low"; reasons: string[] }>;
}

const METRIC_LABEL: Record<string, string> = {
  price: "Price", pool_price: "Pool price", price_change_24h: "24h change", pool_price_change_24h: "Pool 24h change",
  total_supply: "Total supply", fully_diluted_valuation: "FDV", market_cap: "Market cap", volume_24h: "24h volume",
  pool_reserve: "Pool reserve", pool_volume_24h: "Pool 24h volume", pool_buys_24h: "Pool buys 24h", pool_sells_24h: "Pool sells 24h",
  top10_holder_share: "Top-10 holder share", largest_holder_share: "Largest holder share", circulating_supply: "Circulating supply",
  max_supply: "Max supply", holder_count: "Holder count", gt_score: "GT score", mint_authority: "Mint authority", freeze_authority: "Freeze authority",
  returned_pools_reserve_total: "Summed pool reserve (ours)", circulating_share: "Circulating share (ours)",
};

/** The cross-check as plain JSON for the page; null when the run had none (runs before #99, recordings). */
export function crossCheckView(b: Brief): CrossCheckView | null {
  const obs = new Map<string, Observation>();
  for (const p of b.packs) for (const o of p.observations) obs.set(o.id, o);
  const rows: CrossCheckRow[] = [];
  for (const s of b.sections) {
    for (const k of s.crossCheck ?? []) {
      const cg = obs.get(k.observationId);
      const unit = cg?.unit ?? "";
      const show = (v: number | string | null) => (typeof v === "number" ? readable(v, unit, k.metric) : v === null ? "—" : readable(v, unit, k.metric));
      rows.push({
        role: s.role,
        metric: METRIC_LABEL[k.metric] ?? k.metric,
        ids: [k.observationId, k.independentId, k.driftId].filter((x): x is string => Boolean(x)),
        ...(k.poolAddress ? { pool: `${k.poolAddress.slice(0, 4)}…${k.poolAddress.slice(-4)}` } : {}),
        coingecko: show(k.coingecko),
        independent: k.status === "unverified" ? "—" : show(k.independent),
        // Issue #113: for our own figures CoinGecko is the check, and "Independent" holds our value.
        source: k.source === "none" ? "no free source" : k.subject === "ours" ? `${k.source} (checks our figure)` : k.source,
        ...(k.drift !== undefined ? { drift: `${k.drift > 0 ? "+" : ""}${k.drift}${k.driftUnit === "percent" ? "%" : " pts"}` } : {}),
        status: k.status,
        note: k.note,
      });
    }
  }
  if (!rows.length) return null;
  const tally = { aligned: 0, drift: 0, conflict: 0, unverified: 0 };
  for (const r of rows) tally[r.status]++;
  const sources = [...new Set(rows.flatMap((r) => r.source.split(" × ")).filter((x) => x !== "no free source" && !x.endsWith("(checks our figure)")))];
  const flagged: CrossCheckView["flagged"] = [];
  for (const s of b.sections) {
    for (const f of s.findings) {
      const c = f.confidence;
      if (f.status === "ok" && c && (c.level === "low" || c.level === "medium")) flagged.push({ role: s.role, text: readableText(f.text, f.claims, (id) => obs.get(id)?.metric ?? ""), level: c.level, reasons: c.reasons });
    }
  }
  return { rows, tally, sources, flagged };
}

/** One control of the token as the key-exposure panel shows it (#111). */
export interface KeyControlRow {
  label: string;
  scope: "token" | "program";
  kind: string;
  holder: string;
  forge: string;
  detail: string;
  id: string;
  members?: Array<{ holder: string; kind: string; detail: string }>;
  /** For the visuals (#146): the raw holder kind, its exact forge count, and a multisig's member count. */
  kindKey: string;
  forgeN: number | "none" | null;
  memberCount?: number;
}

export interface KeyExposureView {
  minForged: string;
  /** The exact values behind minForged / minForgedPrograms, for the visuals (#146). */
  minForgedN: number | "none" | null;
  minForgedProgramsN: number | "none" | null;
  /** The day the trace read the chain (earliest Safety observation), YYYY-MM-DD. */
  asOf: string | null;
  /** Dated network milestones from the register, shown on the timeline. */
  milestones: ReadonlyArray<{ date: string; label: string }>;
  minForgedPrograms: string;
  exposedKeys: number;
  exposedProgramKeys: number;
  partial: boolean;
  pqSigners: number;
  verifiersLive: string[];
  teamPlan: { team: string; status: string; summary: string; published: string; url: string } | null;
  network: { team: string; summary: string; published: string; url: string };
  rows: KeyControlRow[];
  /** From CoinGecko (#111): post-quantum mentions in News and Insights, and the team's channels. */
  coingecko: { news: string; insights: string; networkNews: string; articles: Array<{ title: string; url?: string; date: string; source?: string }>; channels: string[] } | null;
  ids: { minForged?: string; exposed?: string; plan?: string; verifiers?: string; news?: string; insights?: string; networkNews?: string; channels?: string };
  note: string;
}

const KIND_LABEL: Record<string, string> = {
  wallet: "Ed25519 wallet", "pq-signer": "post-quantum signer", squads: "Squads multisig", "spl-multisig": "SPL Token multisig",
  program: "program-derived address", none: "not set", immutable: "immutable", builtin: "builtin", unknown: "not determined",
};
const short = (a: string | null) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "—");
const forgeText = (f: number | string | null) => (f === null ? "not determined" : f === "none" ? "no Ed25519 path" : `${f} signature${f === 1 ? "" : "s"}`);

/** The day the control-key trace read the chain: the earliest retrieval among its observations. */
function keyAsOf(obs: Observation[]): string | null {
  const days = obs.filter((o) => /^(control_|pq_)/.test(o.metric)).map((o) => o.source.retrievedAt.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return days[0] ?? null;
}

/** The control-key trace as plain JSON for the page; null for runs before #111 or without RPC. */
export function keyExposureView(b: Brief): KeyExposureView | null {
  const k = b.sections.find((s) => s.role === "safety")?.keyExposure;
  if (!k) return null;
  const obs = b.packs.find((p) => p.role === "safety")?.observations ?? [];
  const id = (m: string) => obs.find((o) => o.metric === m)?.id;
  return {
    minForged: forgeText(k.minForged), minForgedPrograms: forgeText(k.minForgedPrograms),
    minForgedN: k.minForged, minForgedProgramsN: k.minForgedPrograms,
    asOf: keyAsOf(obs),
    milestones: k.network.url === NETWORK_PLAN_URL ? NETWORK_MILESTONES : [],
    exposedKeys: k.exposedKeys.length, exposedProgramKeys: k.exposedProgramKeys.length, partial: k.partial,
    pqSigners: k.pqSigners ?? 0, verifiersLive: k.verifiersLive ?? [],
    teamPlan: k.teamPlan ? { team: k.teamPlan.team, status: k.teamPlan.status, summary: k.teamPlan.summary, published: k.teamPlan.published, url: k.teamPlan.url } : null,
    network: k.network,
    rows: k.controls.map((c) => ({
      label: c.label, scope: c.scope, kind: KIND_LABEL[c.holder.kind] ?? c.holder.kind, holder: short(c.holder.address), forge: forgeText(c.holder.forge),
      detail: c.holder.detail, id: c.observationId, kindKey: c.holder.kind, forgeN: c.holder.forge,
      ...(c.holder.members?.length ? { memberCount: c.holder.members.length } : {}),
      ...(c.holder.members?.length || c.holder.configAuthority ? { members: [...(c.holder.members ?? []), ...(c.holder.configAuthority ? [{ ...c.holder.configAuthority, detail: `Config authority. ${c.holder.configAuthority.detail}` }] : [])]
        .map((m) => ({ holder: short(m.address), kind: KIND_LABEL[m.kind] ?? m.kind, detail: m.detail })) } : {}),
    })),
    coingecko: k.coingecko ? {
      news: k.coingecko.news === null ? "unavailable" : `${k.coingecko.news.length}`,
      insights: k.coingecko.insights === null ? "unavailable" : `${k.coingecko.insights.length}`,
      networkNews: k.coingecko.networkNews === null ? "unavailable" : `${k.coingecko.networkNews.length}`,
      articles: [...(k.coingecko.news ?? []), ...(k.coingecko.insights ?? []), ...(k.coingecko.networkNews ?? [])].slice(0, 6)
        .map((a) => ({ title: a.title, date: a.postedAt.slice(0, 10), ...(a.url ? { url: a.url } : {}), ...(a.source ? { source: a.source } : {}) })),
      channels: k.coingecko.channels ? [k.coingecko.channels.homepage, k.coingecko.channels.twitter, ...k.coingecko.channels.announcements, ...k.coingecko.channels.github].filter((x): x is string => Boolean(x)) : [],
    } : null,
    ids: { minForged: id("pq_min_forged_keys"), exposed: id("pq_exposed_keys"), plan: id("team_pq_plan"), verifiers: id("pq_verifiers_live"),
      news: id("cg_pq_news"), insights: id("cg_pq_insights"), networkNews: id("cg_pq_news_solana"), channels: id("team_channels") },
    note: k.note,
  };
}
