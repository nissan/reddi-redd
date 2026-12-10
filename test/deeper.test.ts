// Paid Go deeper (#144): the Budget stays open after the brief, follow-ups are paid from it,
// a derived spender resumes it, and an idle Budget closes by itself after an hour.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Keypair, PublicKey } from "@solana/web3.js";
import x402 from "@redditech/x402-solana";
import budgets from "@redditech/x402-solana/budget";
import { buildView } from "../src/view.ts";
import type { Recording } from "../src/verify/recording.ts";
import { BudgetSession, deriveSpender, type OpenBudget } from "../src/rap/budget.ts";
import { autoCloseAt, autoCloseDue, budgetAlreadyClosed, closeRetryDue, MAX_CLOSE_ATTEMPTS, MAX_OPEN_MINUTES, deeperMessage, deeperPublic, DEEPER_TOPICS, estimateUsdc, followUpSectionKey, idleExpired, IDLE_CLOSE_MINUTES, isDeeperTopic, previousFindings, specialistOf, withFollowUps, type DeeperState, type FollowUp } from "../src/deeper.ts";
import { ruleAnswer } from "../src/a2ui/concierge.ts";
import { validate, dataModelOf } from "../src/a2ui/catalog.ts";

const rec = JSON.parse(readFileSync(new URL("../fixtures/runs/2026-12-06-jup-devnet.json", import.meta.url), "utf8")) as Recording;
const brief = rec.brief;
const payer = Keypair.fromSeed(new Uint8Array(32).fill(7));
const nonce = new Uint8Array(16).fill(3);

test("the spender is derived from the payer and the Budget nonce, so nothing secret is stored", () => {
  const a = deriveSpender(payer, nonce);
  assert.equal(a.publicKey.toBase58(), deriveSpender(payer, nonce).publicKey.toBase58());
  assert.notEqual(a.publicKey.toBase58(), deriveSpender(payer, new Uint8Array(16).fill(4)).publicKey.toBase58());
  assert.notEqual(a.publicKey.toBase58(), deriveSpender(Keypair.fromSeed(new Uint8Array(32).fill(8)), nonce).publicKey.toBase58());
  assert.notEqual(a.publicKey.toBase58(), payer.publicKey.toBase58());
});

function fakeConnection(network: "solana-devnet", account: boolean) {
  const hashes = x402.SOLANA_GENESIS_HASHES as Record<string, string>;
  return { getGenesisHash: async () => hashes[network], getAccountInfo: async () => (account ? { data: Buffer.alloc(0) } : null) } as never;
}

const { budgetAddress } = budgets;
const programId = new PublicKey(rec.programId);
const offers = [{ role: "market", programId, mint: new PublicKey(rec.mint) }] as never;
const state = (over: Partial<OpenBudget> = {}): OpenBudget => ({
  budget: budgetAddress(payer.publicKey, nonce, programId).toBase58(),
  createdSlot: "100", nonce: Buffer.from(nonce).toString("hex"), total: "80000", openSignature: "sig", sequences: { market: 2, safety: 1 }, ...over,
});

test("resume restores the open Budget and its call sequences", async () => {
  const s = await BudgetSession.resume({ connection: fakeConnection("solana-devnet", true), network: "solana-devnet", payer, offers, state: state() });
  const back = s.state();
  assert.equal(back.budget, state().budget);
  assert.equal(back.nonce, state().nonce);
  assert.deepEqual(back.sequences, { market: 2, safety: 1 });
});

test("resume refuses a Budget of another payer, a bad nonce, and a closed Budget", async () => {
  const other = Keypair.fromSeed(new Uint8Array(32).fill(9));
  await assert.rejects(BudgetSession.resume({ connection: fakeConnection("solana-devnet", true), network: "solana-devnet", payer: other, offers, state: state() }), /does not belong to this payer/);
  await assert.rejects(BudgetSession.resume({ connection: fakeConnection("solana-devnet", true), network: "solana-devnet", payer, offers, state: state({ nonce: "abcd" }) }), /not 16 bytes/);
  await assert.rejects(BudgetSession.resume({ connection: fakeConnection("solana-devnet", false), network: "solana-devnet", payer, offers, state: state() }), /the Budget is closed/);
});

test("an open Budget closes by itself only after an hour with no follow-up", () => {
  const now = Date.parse("2026-12-10T06:00:00Z");
  assert.equal(IDLE_CLOSE_MINUTES, 60);
  assert.equal(idleExpired(new Date(now - 59 * 60_000).toISOString(), now), false);
  assert.equal(idleExpired(new Date(now - 60 * 60_000).toISOString(), now), true);
});

test("topics map to the specialist that answers them", () => {
  assert.deepEqual(DEEPER_TOPICS.map(specialistOf), ["market", "liquidity", "safety", "safety"]);
  assert.ok(isDeeperTopic("post-quantum"));
  assert.ok(!isDeeperTopic("composer"));
});

const safetyPack = brief.packs.find((p) => p.role === "safety")!;
const ok = (text: string) => ({ text, claims: [], status: "ok" as const, reasons: [] });
const followUp = (topic: FollowUp["topic"], budget: string, cost: string, findings = [ok(`More on ${topic}.`)], failure?: string): FollowUp => ({
  topic, budget, at: "2026-12-10T06:00:00Z", findings,
  payment: { role: specialistOf(topic), provider: "p", status: 200, inputTokens: 1, outputTokens: 1, cost, receiptVerified: true },
  ...(failure ? { failure } : {}),
});

test("the follow-up message is the same pack plus the focus and what was already said", () => {
  const prev = previousFindings(brief.sections, "safety", [followUp("safety", "B", "0.0001")]);
  assert.ok(prev.includes("More on safety."));
  const msg = JSON.parse(deeperMessage(brief.asset, safetyPack, "post-quantum", prev)) as { deeper: { focus: string; previous: string[] } };
  assert.match(msg.deeper.focus, /post-quantum/);
  assert.deepEqual(msg.deeper.previous, prev);
  assert.ok(JSON.stringify(msg).includes(safetyPack.observations[0]!.id));
});

test("the public view of the Budget hides the nonce and sequences, and counts only this Budget's spend", () => {
  const s: DeeperState = {
    budget: state(), opener: "saved", status: "open", openedAt: "2026-12-10T05:00:00Z", lastActivity: "2026-12-10T05:30:00Z",
    followUps: [followUp("safety", "OLD", "0.000400"), followUp("post-quantum", state().budget, "0.000300"), followUp("market", state().budget, "0", [], "no answer")],
  };
  const pub = deeperPublic(s, brief.payments!.calls);
  const json = JSON.stringify(pub);
  assert.ok(!json.includes(state().nonce));
  assert.ok(!json.includes("sequences"));
  assert.equal(pub.spentUsdc, "0.000300");
  assert.equal(pub.totalUsdc, "0.080000");
  assert.equal(pub.closesAt, "2026-12-10T06:30:00.000Z");
  assert.equal(pub.followUps.length, 3);
  assert.equal(pub.followUps[2]!.failure, "no answer");
  const est = estimateUsdc(brief.payments!.calls, "safety");
  assert.equal(pub.estimates.safety, est);
  assert.equal(pub.estimates["post-quantum"], est);
  assert.equal(deeperPublic({ ...s, status: "finalised" }, brief.payments!.calls).closesAt, undefined);
});

test("answered follow-ups show in Go deeper as audited sections; failed ones and the stored sections are untouched", () => {
  const s = { followUps: [followUp("safety", "B", "0.0001"), followUp("safety", "B", "0.0001", [], "bad JSON"), followUp("safety", "B", "0.0002", [ok("Second.")])] } as DeeperState;
  const b = withFollowUps(brief, s);
  assert.deepEqual(b.sections.slice(0, brief.sections.length), brief.sections);
  assert.deepEqual(b.sections.slice(brief.sections.length).map((x) => x.role), [followUpSectionKey("safety", 1), followUpSectionKey("safety", 2)]);
  const view = buildView(b);
  assert.equal(view.sections.find((x) => x.role === "safety-deeper-1")!.title, "Safety, paid follow-up 1");
  const comps = ruleAnswer("Go deeper on safety", view);
  assert.ok(comps.some((c) => c.component === "SentenceAudit" && c.section["@path"] === "/sections/safety-deeper-2"));
  assert.ok(comps.some((c) => c.component === "Text" && /paid follow-up was a new call/.test(c.text)));
  assert.ok(validate(comps, dataModelOf(view)).ok);
  const plain = ruleAnswer("Go deeper on safety", buildView(brief));
  assert.ok(plain.some((c) => c.component === "Text" && /nothing was paid/.test(c.text)));
  assert.equal(withFollowUps(brief, null), brief);
});

test("however busy, a Budget closes by itself 100 minutes after it opened, inside its on-chain window", () => {
  const opened = Date.parse("2026-12-10T05:00:00Z");
  const s = { openedAt: new Date(opened).toISOString(), lastActivity: new Date(opened + 90 * 60_000).toISOString() };
  assert.equal(MAX_OPEN_MINUTES, 100);
  assert.equal(autoCloseAt(s), opened + 100 * 60_000);
  assert.equal(autoCloseDue(s, opened + 99 * 60_000), false);
  assert.equal(autoCloseDue(s, opened + 100 * 60_000), true);
  assert.equal(autoCloseAt({ ...s, lastActivity: new Date(opened + 10 * 60_000).toISOString() }), opened + 70 * 60_000);
});

test("a failed close is retried by the sweep with a growing wait, a bounded number of times", () => {
  const at = Date.parse("2026-12-10T08:00:00Z");
  const failed = { status: "close-failed" as const, closedAt: "2026-12-10T08:00:00Z", closeAttempts: 1 };
  assert.equal(closeRetryDue(failed, at + 9 * 60_000), false);
  assert.equal(closeRetryDue(failed, at + 10 * 60_000), true);
  assert.equal(closeRetryDue({ ...failed, closeAttempts: 2 }, at + 15 * 60_000), false);
  assert.equal(closeRetryDue({ ...failed, closeAttempts: 2 }, at + 20 * 60_000), true);
  // A row stored before attempts were counted retries as attempt 1.
  assert.equal(closeRetryDue({ status: "close-failed", closedAt: failed.closedAt }, at + 10 * 60_000), true);
  assert.equal(closeRetryDue({ ...failed, closeAttempts: MAX_CLOSE_ATTEMPTS }, at + 24 * 3600_000), false);
  assert.equal(closeRetryDue({ ...failed, status: "open" }, at + 24 * 3600_000), false);
});

test("the reading page sees why a close failed, only while it has", () => {
  const base = { budget: { budget: "B", createdSlot: "1", nonce: "00".repeat(16), total: "80000", openSignature: "S", sequences: {} }, opener: "run" as const, openedAt: "2026-12-10T07:00:00Z", lastActivity: "2026-12-10T07:00:00Z", followUps: [] };
  assert.equal(deeperPublic({ ...base, status: "close-failed", closeError: "boom" }, []).closeError, "boom");
  assert.equal(deeperPublic({ ...base, status: "auto-closed", closeError: "boom" }, []).closeError, undefined);
});

test("a Budget already closed on chain is recognised in both wordings, and nothing else is", () => {
  assert.equal(budgetAlreadyClosed("the Budget is closed"), true);
  assert.equal(budgetAlreadyClosed("Simulation failed: custom program error: The budget is already closed"), true);
  assert.equal(budgetAlreadyClosed("block height exceeded"), false);
  assert.equal(budgetAlreadyClosed("the Budget is open"), false);
});
