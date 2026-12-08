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

export interface ViewObservation {
  id: string;
  metric: string;
  /** Exact value as stored, for the citation. */
  exact: string;
  /** Rounded for reading. */
  readable: string;
  unit: string;
  coverage: string;
  endpoint: string;
  query: string;
  pointer: string;
  retrievedAt: string;
  observedAt?: string;
  digest: string;
  synthetic: boolean;
  derivation?: string;
  note?: string;
  /** x402 data purchase, when this response was bought per call. */
  payment?: { amountUsdc: string; network: string; transaction?: string; explorer?: string };
}

export interface ViewClaim {
  id: string;
  written: string;
  observed: string;
  ok: boolean;
}

export interface ViewSentence {
  text: string;
  /** Observation IDs cited, in order. */
  ids: string[];
  status: "ok" | "withheld";
  /** The checker's reasons, when withheld. Never hidden. */
  reasons: string[];
  claims: ViewClaim[];
  /** Original text before figures were rounded for reading. */
  original?: string;
}

export interface ViewSection {
  role: string;
  title: string;
  sentences: ViewSentence[];
  passed: number;
  withheld: number;
}

export interface ViewCharge {
  role: string;
  provider: string;
  status: number;
  inputTokens: number;
  outputTokens: number;
  costUsdc: string;
  /** The server's verdict when the run happened. The browser re-checks the signature itself. */
  serverVerified: boolean;
  /** Canonical receipt bytes the provider signed, and the signature, for in-browser verification. */
  receipt?: { canonical: string; signature: string; providerId: string };
}

export interface BriefView {
  asset: { name: string; symbol: string; mint: string };
  synthetic: boolean;
  answers: Answer[];
  summary?: { status: "ok" | "withheld"; sentences: ViewSentence[]; openQuestions: ViewSentence[]; reasons: string[] };
  sections: ViewSection[];
  observations: Record<string, ViewObservation>;
  pools: Array<{ name: string; dex: string; side: string; reserve: string }>;
  decisions: string[];
  quoteUsdc: string;
  payments?: {
    network: string;
    cluster: string;
    budget: string;
    openSignature: string;
    closeSignature?: string;
    lockedUsdc: string;
    currency: string;
    charges: ViewCharge[];
  };
  cost: { specialistsUsdc: string; dataUsdc: string; totalUsdc: string };
  checker: { passed: number; withheld: number };
}

const TITLE: Record<string, string> = { market: "Market", liquidity: "Liquidity", safety: "Safety" };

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
    title: TITLE[s.role] ?? s.role,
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
