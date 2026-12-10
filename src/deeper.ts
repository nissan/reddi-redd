/**
 * Paid Go deeper (#144): while a run's Budget is open, a reader can ask one specialist to go
 * deeper on its section. The specialist gets the same evidence pack plus what it already wrote,
 * answers with new findings in the same JSON, and the claim checker checks them like any other.
 * Everything here is pure; lib/server/deeper.ts does the paying and the storing.
 */
import type { CheckedFinding } from "./claims.ts";
import type { ConfirmedAsset, EvidencePack } from "./evidence/types.ts";
import type { Brief, Payment } from "./brief.ts";
import { packMessage } from "./specialists/rap.ts";
import { POST_QUANTUM_ROLE } from "./postQuantumText.ts";

/** A Go deeper topic: one of the brief's sections. */
export type DeeperTopic = "market" | "liquidity" | "safety" | typeof POST_QUANTUM_ROLE;
export const DEEPER_TOPICS: DeeperTopic[] = ["market", "liquidity", "safety", POST_QUANTUM_ROLE];
export const isDeeperTopic = (s: string): s is DeeperTopic => (DEEPER_TOPICS as string[]).includes(s);

/** The specialist that answers a topic: post-quantum exposure is the Safety specialist's evidence. */
export function specialistOf(topic: DeeperTopic): "market" | "liquidity" | "safety" {
  return topic === POST_QUANTUM_ROLE ? "safety" : topic;
}

/** What the reader asked the specialist to go deeper on. */
export const FOCUS: Record<DeeperTopic, string> = {
  market: "price, volume and market cap across the sources, where they agree and where they differ, and the trend figures you did not discuss",
  liquidity: "each pool's depth and share, how concentrated liquidity is, and the pools and venues you did not discuss",
  safety: "authorities, holder concentration and the third-party indicators you did not discuss",
  [POST_QUANTUM_ROLE]: "post-quantum exposure in full: for each control, who signs and how many Ed25519 signatures would exercise it, the multisigs behind them, the programs it depends on, the issuer's and the network's plans, and what CoinGecko News says",
};

/** One paid follow-up, as stored on the run. Receipts and costs as for the brief's own calls. */
export interface FollowUp {
  topic: DeeperTopic;
  /** The Budget that paid for it. */
  budget: string;
  at: string;
  payment: Payment;
  findings: CheckedFinding[];
  /** Set when the specialist's answer could not be used; nothing else is shown then. */
  failure?: string;
}

/** The earlier findings this topic's section holds: what the specialist is told it already said. */
export function previousFindings(sections: Array<{ role: string; findings: CheckedFinding[] }>, topic: DeeperTopic, followUps: FollowUp[] = []): string[] {
  const own = sections.find((s) => s.role === topic)?.findings ?? [];
  const more = followUps.filter((f) => f.topic === topic).flatMap((f) => f.findings);
  return [...own, ...more].filter((f) => f.status === "ok").map((f) => f.text).slice(0, 16);
}

/** The follow-up's user message: the pack as for the first call, plus the deeper request. */
export function deeperMessage(asset: ConfirmedAsset, pack: EvidencePack, topic: DeeperTopic, previous: string[]): string {
  const base = JSON.parse(packMessage(asset, pack)) as Record<string, unknown>;
  return JSON.stringify({ ...base, deeper: { focus: FOCUS[topic], previous } });
}

/** A follow-up as a brief section, so the reading view and the sentence audit can show it. */
export function followUpSectionKey(topic: DeeperTopic, n: number): string {
  return `${topic}-deeper-${n}`;
}

/**
 * About what one follow-up costs, from what the same specialist's first call cost. The follow-up
 * sends the same pack plus the earlier findings, so it is about the same size or a little more.
 * An estimate: the provider charges what is actually used, and the receipt says so.
 */
export function estimateUsdc(calls: Payment[], specialist: string): string | null {
  const first = calls.find((c) => c.role === specialist && c.status === 200);
  if (!first) return null;
  return (Number(first.cost) * 1.25).toFixed(6);
}

/** A Budget left open closes by itself after this long with no follow-up (owner's choice, 10 Dec 2026). */
export const IDLE_CLOSE_MINUTES = 60;

/** Whether an open Budget has been idle long enough to close by itself. */
export function idleExpired(lastActivity: string, now = Date.now()): boolean {
  return now - new Date(lastActivity).getTime() >= IDLE_CLOSE_MINUTES * 60_000;
}

/**
 * However busy, a Budget closes this long after it opened: its on-chain open window is about two
 * hours (18,000 slots), and it must be closed by its payer before then, with time to spare.
 */
export const MAX_OPEN_MINUTES = 100;

/** When an open Budget closes by itself: an hour after the last question, or at the age limit. */
export function autoCloseAt(state: Pick<DeeperState, "openedAt" | "lastActivity">): number {
  return Math.min(new Date(state.lastActivity).getTime() + IDLE_CLOSE_MINUTES * 60_000, new Date(state.openedAt).getTime() + MAX_OPEN_MINUTES * 60_000);
}

/** A failed close is tried again by the sweep, CLOSE_RETRY_MINUTES × attempts after the last try, up to MAX_CLOSE_ATTEMPTS. */
export const CLOSE_RETRY_MINUTES = 10;
export const MAX_CLOSE_ATTEMPTS = 6;
export const closeRetryDue = (state: Pick<DeeperState, "status" | "closedAt" | "closeAttempts">, now = Date.now()) =>
  state.status === "close-failed" && (state.closeAttempts ?? 1) < MAX_CLOSE_ATTEMPTS &&
  now >= new Date(state.closedAt ?? 0).getTime() + CLOSE_RETRY_MINUTES * 60_000 * (state.closeAttempts ?? 1);

/**
 * Whether a resume or close error means the Budget is already closed on chain: our own resume
 * check ("the Budget is closed", account gone) or the program's answer ("The budget is already
 * closed", for example after a provider closed it once its slice was posted).
 */
export const budgetAlreadyClosed = (message: string) => /the budget is closed|budget is already closed/i.test(message);

export const autoCloseDue = (state: Pick<DeeperState, "openedAt" | "lastActivity">, now = Date.now()) => now >= autoCloseAt(state);

/** A run's open (or since closed) Go deeper Budget, stored with the run. Nothing in it is secret. */
export interface DeeperState {
  budget: import("./rap/budget.ts").OpenBudget;
  /** "run": left open by the run itself; "saved": opened later on a saved report. */
  opener: "run" | "saved";
  status: "open" | "finalised" | "auto-closed" | "close-failed";
  openedAt: string;
  /** The last open or follow-up; the idle close counts from here. */
  lastActivity: string;
  closedAt?: string;
  closeSignature?: string;
  /** Why the last close failed (redacted), and how many closes were tried: the sweep retries a failed close. */
  closeError?: string;
  closeAttempts?: number;
  followUps: FollowUp[];
  /** While a paid follow-up is in flight: no second one starts before this time. */
  busyUntil?: string;
  /** Earlier Budgets on this run, once closed: kept so every receipt stays on the record. */
  earlier?: Array<Pick<DeeperState, "budget" | "opener" | "status" | "openedAt" | "closedAt" | "closeSignature">>;
}

/** What the reading page may see: everything except the nonce and the call sequences. */
export interface DeeperPublic {
  budget: string;
  totalUsdc: string;
  spentUsdc: string;
  status: DeeperState["status"];
  opener: DeeperState["opener"];
  openSignature: string;
  closeSignature?: string;
  /** Only while a close has failed: the reason, redacted. */
  closeError?: string;
  /** When an open Budget closes by itself if nobody asks anything. */
  closesAt?: string;
  followUps: Array<{ topic: DeeperTopic; at: string; costUsdc: string; receiptVerified: boolean; passed: number; withheld: number; failure?: string }>;
  /** About what one more follow-up costs, per topic. */
  estimates: Partial<Record<DeeperTopic, string>>;
}

export function deeperPublic(state: DeeperState, firstCalls: Payment[]): DeeperPublic {
  const spent = state.followUps.filter((f) => f.budget === state.budget.budget).reduce((t, f) => t + Number(f.payment.cost), 0);
  const estimates: Partial<Record<DeeperTopic, string>> = {};
  for (const t of DEEPER_TOPICS) {
    const e = estimateUsdc(firstCalls, specialistOf(t));
    if (e) estimates[t] = e;
  }
  return {
    budget: state.budget.budget,
    totalUsdc: (Number(state.budget.total) / 1e6).toFixed(6),
    spentUsdc: spent.toFixed(6),
    status: state.status,
    opener: state.opener,
    openSignature: state.budget.openSignature,
    ...(state.closeSignature ? { closeSignature: state.closeSignature } : {}),
    ...(state.status === "close-failed" && state.closeError ? { closeError: state.closeError } : {}),
    ...(state.status === "open" ? { closesAt: new Date(autoCloseAt(state)).toISOString() } : {}),
    followUps: state.followUps.map((f) => ({
      topic: f.topic,
      at: f.at,
      costUsdc: f.payment.cost,
      receiptVerified: f.payment.receiptVerified,
      passed: f.findings.filter((x) => x.status === "ok").length,
      withheld: f.findings.filter((x) => x.status !== "ok").length,
      ...(f.failure ? { failure: f.failure } : {}),
    })),
    estimates,
  };
}

/**
 * The brief with each answered follow-up as a section of its own after the stored ones, for the
 * Go deeper view: the stored sections are untouched, so the brief itself still reads as it was.
 */
export function withFollowUps(brief: Brief, state: DeeperState | null | undefined): Brief {
  const extra: Brief["sections"] = [];
  for (const topic of DEEPER_TOPICS) {
    (state?.followUps ?? []).filter((f) => f.topic === topic && !f.failure).forEach((f, i) => extra.push({ role: followUpSectionKey(topic, i + 1), findings: f.findings }));
  }
  return extra.length ? { ...brief, sections: [...brief.sections, ...extra] } : brief;
}
