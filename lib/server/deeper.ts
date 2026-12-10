import "server-only";
/**
 * Paid Go deeper (#144). A paid live run leaves its Budget open after the brief; while it is open a
 * reader can ask one specialist at a time to go deeper, paid from that Budget, until they press
 * Finalise. A Budget nobody touches for IDLE_CLOSE_MINUTES closes by itself (owner's choice, 10 Dec
 * 2026), and every Budget closes by MAX_OPEN_MINUTES, inside its on-chain open window. A saved report whose Budget is closed can open a new
 * one under the same guards as a run. Every state change goes through store().claimDeeper, so two
 * requests never pay or close at once.
 */
import { Connection } from "@solana/web3.js";
import { BudgetSession, discover, type OpenBudget } from "../../src/rap/budget.ts";
import { checkFindings, type CheckedFinding } from "../../src/claims.ts";
import { completionText, parseFindings } from "../../src/specialists/rap.ts";
import { signedReceipt } from "../../src/receipts.ts";
import { redact } from "../../src/events.ts";
import type { Brief } from "../../src/brief.ts";
import {
  autoCloseDue, budgetAlreadyClosed, closeRetryDue, deeperMessage, followUpSectionKey, previousFindings, specialistOf,
  type DeeperState, type DeeperTopic, type FollowUp,
} from "../../src/deeper.ts";
import { buyer, liveConfig } from "./config.ts";
import { store, type RunRow } from "./store.ts";
import { RunRefused } from "./runs.ts";

const PAID_ROLES = ["market", "liquidity", "safety", "composer"] as const;
/** A free devnet model can take minutes; the in-flight mark outlives the longest call. */
const BUSY_MS = 6 * 60_000;
const MAX_TOKENS = 16000;

const connection = () => new Connection(liveConfig().rpcUrl, "confirmed");
const offers = () => {
  const cfg = liveConfig();
  const base = cfg.providersOrigin.replace(/\/+$/, "");
  return Promise.all(PAID_ROLES.map((r) => discover(r, `${base}/${r}`, cfg.network)));
};

/** The state a run that just finished stores when it left its Budget open. */
export function openedByRun(state: OpenBudget): DeeperState {
  const now = new Date().toISOString();
  return { budget: state, opener: "run", status: "open", openedAt: now, lastActivity: now, followUps: [] };
}

function paidBrief(run: RunRow | undefined): { run: RunRow; brief: Brief } {
  if (!run || run.status !== "done" || !run.brief) throw new RunRefused("no finished brief on this run", 404);
  if (run.mode !== "live" || run.settlement === "none" || !run.brief.payments) throw new RunRefused("Go deeper is paid only on live devnet runs; this brief shows its stored view.", 409);
  return { run, brief: run.brief };
}

async function claim(id: string, statuses: DeeperState["status"][] = ["open"]): Promise<DeeperState> {
  const until = new Date(Date.now() + BUSY_MS).toISOString();
  if (!(await store().claimDeeper(id, until, statuses))) {
    const d = (await store().get(id))?.deeper;
    if (!d || !statuses.includes(d.status)) throw new RunRefused("This brief's budget is closed. Open a new one to go deeper.", 409);
    throw new RunRefused("A Go deeper call is already running on this brief. Wait for it, then ask again.", 409);
  }
  return (await store().get(id))!.deeper!;
}

const release = (id: string, state: DeeperState) => store().setDeeper(id, { ...state, busyUntil: undefined });

/**
 * One paid follow-up: the topic's specialist gets its pack plus what it already wrote, and the
 * reply is checked like any finding. Returns the follow-up as stored.
 */
export async function goDeeper(id: string, topic: DeeperTopic): Promise<FollowUp> {
  const { brief } = paidBrief(await store().get(id));
  const state = await claim(id);
  try {
    if (autoCloseDue(state)) {
      const closed = await closeBudget(state, "auto-closed");
      await release(id, closed);
      throw new RunRefused("This brief's budget has closed by itself (an hour with no Go deeper call, or its time limit). Open a new one to go deeper.", 409);
    }
    const role = specialistOf(topic);
    const pack = brief.packs.find((p) => p.role === role);
    if (!pack) throw new RunRefused(`this brief has no ${role} evidence`, 409);
    let session: BudgetSession;
    try {
      session = await BudgetSession.resume({ connection: connection(), network: liveConfig().network, payer: buyer(), offers: await offers(), state: state.budget });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (budgetAlreadyClosed(message)) {
        await release(id, { ...state, status: "auto-closed", closedAt: new Date().toISOString() });
        throw new RunRefused("This brief's budget is already closed on chain. Open a new one to go deeper.", 409);
      }
      await release(id, state);
      throw new RunRefused(`The budget could not be reached just now: ${redact(message)}`, 502);
    }
    const body = JSON.stringify({ messages: [{ role: "user", content: deeperMessage(brief.asset, pack, topic, previousFindings(brief.sections, topic, state.followUps)) }], max_tokens: MAX_TOKENS, temperature: 0 });
    let followUp: FollowUp;
    try {
      const call = await session.call(role, body);
      const payment = {
        role, provider: call.provider, status: call.status, inputTokens: call.inputTokens, outputTokens: call.outputTokens, cost: call.cost, receiptVerified: call.receiptVerified,
        ...(signedReceipt(call.receipt, call.provider) ? { receipt: signedReceipt(call.receipt, call.provider)! } : {}),
      };
      const parsed = call.status === 200 ? parseFindings(completionText(call.text)) : undefined;
      const findings: CheckedFinding[] = parsed ? checkFindings(parsed, brief.packs, brief.asset.mint) : [];
      followUp = {
        topic, budget: state.budget.budget, at: new Date().toISOString(), payment, findings,
        ...(call.status !== 200 ? { failure: `the ${role} specialist did not answer (HTTP ${call.status}; a failed call is not charged)` } : !parsed ? { failure: `the ${role} specialist's answer was not valid findings JSON, so none of it is shown; it answered, so the call was charged (${call.cost} USDC)` } : {}),
      };
    } catch (error) {
      // Keep the sequence the provider may have seen, so the next call never reuses it.
      await release(id, { ...state, budget: session.state() });
      throw new RunRefused(`The ${role} specialist could not be called: ${redact(error instanceof Error ? error.message : String(error))}`, 502);
    }
    const now = new Date().toISOString();
    await release(id, { ...state, budget: session.state(), lastActivity: now, followUps: [...state.followUps, followUp] });
    return followUp;
  } catch (error) {
    // Never leave the busy mark behind: whatever failed, the next request may try again.
    const d = (await store().get(id).catch(() => undefined))?.deeper;
    if (d?.busyUntil) await release(id, d).catch(() => {});
    throw error instanceof RunRefused ? error : new RunRefused(`The follow-up could not be made: ${redact(error instanceof Error ? error.message : String(error))}`, 502);
  }
}

async function closeBudget(state: DeeperState, as: "finalised" | "auto-closed"): Promise<DeeperState> {
  const now = new Date().toISOString();
  try {
    const session = await BudgetSession.resume({ connection: connection(), network: liveConfig().network, payer: buyer(), offers: await offers(), state: state.budget });
    const signature = await session.close();
    return { ...state, status: as, closedAt: now, closeSignature: signature, closeError: undefined };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Already closed on chain (by the RAP app, or by a provider once its slice was posted): record it as closed, with no signature here.
    if (budgetAlreadyClosed(message)) return { ...state, status: as, closedAt: now, closeError: undefined };
    // Keep the reason (redacted) on the run and in the function log: a failed close is retried by the sweep.
    const reason = redact(message).slice(0, 300);
    const attempts = (state.closeAttempts ?? 0) + 1;
    console.error(`Go deeper: closing Budget ${state.budget.budget} failed (attempt ${attempts}): ${reason}`);
    return { ...state, status: "close-failed", closedAt: now, closeError: reason, closeAttempts: attempts };
  }
}

/** Close a Budget whose state could not be stored, right after its run. */
export const closeKept = (state: DeeperState) => closeBudget(state, "finalised");

/** Finalise: close the Budget now. Unreserved funds return at once, the rest after the dispute window. */
export async function finalise(id: string): Promise<DeeperState> {
  paidBrief(await store().get(id));
  // A Budget whose close failed can be finalised again.
  const state = await claim(id, ["open", "close-failed"]);
  const closed = await closeBudget(state, "finalised");
  await release(id, closed);
  return closed;
}

/**
 * Close every open Budget idle past the limit, and try again on a Budget whose close failed (with a
 * growing wait, a bounded number of times). Cheap when none is open; safe to call on any request.
 */
export async function sweepIdle(): Promise<string[]> {
  const open = await store().openDeepers().catch(() => [] as RunRow[]);
  const closed: string[] = [];
  for (const run of open) {
    const d = run.deeper;
    if (!d) continue;
    const retry = closeRetryDue(d);
    if (!(d.status === "open" ? autoCloseDue(d) : retry)) continue;
    if (!(await store().claimDeeper(run.id, new Date(Date.now() + BUSY_MS).toISOString(), [d.status]))) continue;
    const state = (await store().get(run.id))!.deeper!;
    await release(run.id, await closeBudget(state, "auto-closed"));
    closed.push(run.id);
  }
  return closed;
}

/**
 * Open a new Budget on a saved report whose Budget is closed. Same guards as a run: live runs
 * configured, no paid run in progress, and it counts against the daily cap.
 */
export async function openForSaved(id: string): Promise<DeeperState> {
  const cfg = liveConfig();
  if (!cfg.ready) throw new RunRefused("Live runs are not configured on this deployment.", 503);
  const { run } = paidBrief(await store().get(id));
  if (run.deeper?.status === "open") return run.deeper;
  if (run.deeper?.status === "close-failed") throw new RunRefused("This brief's last Budget has not closed yet. Close it first (Try closing it again), then open a new one.", 409);
  if (await store().running()) throw new RunRefused("A paid devnet run is in progress. Try again when it finishes.", 409);
  const used = (await store().liveRunsSince(new Date(Date.now() - 24 * 3600_000))) + (await store().deeperOpenedSince(new Date(Date.now() - 24 * 3600_000)));
  if (used >= cfg.dailyCap) throw new RunRefused(`Today's ${cfg.dailyCap} paid devnet budgets are used. The stored Go deeper view is free.`, 429);
  const session = await BudgetSession.open({ connection: connection(), network: cfg.network, payer: buyer(), offers: await offers(), maxTotal: cfg.maxBudgetMicro });
  const now = new Date().toISOString();
  const prev = run.deeper;
  const state: DeeperState = {
    budget: session.state(), opener: "saved", status: "open", openedAt: now, lastActivity: now,
    followUps: prev?.followUps ?? [],
    ...(prev ? { earlier: [...(prev.earlier ?? []), { budget: prev.budget, opener: prev.opener, status: prev.status, openedAt: prev.openedAt, ...(prev.closedAt ? { closedAt: prev.closedAt } : {}), ...(prev.closeSignature ? { closeSignature: prev.closeSignature } : {}) }] } : {}),
  };
  await store().setDeeper(id, state);
  return state;
}

/** The follow-ups for one topic as brief sections, for the reading view and the sentence audit. */
export function followUpSections(state: DeeperState | null | undefined, topic: DeeperTopic): Array<{ role: string; findings: CheckedFinding[] }> {
  return (state?.followUps ?? []).filter((f) => f.topic === topic && !f.failure).map((f, i) => ({ role: followUpSectionKey(topic, i + 1), findings: f.findings }));
}
