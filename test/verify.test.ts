import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair, PublicKey } from "@solana/web3.js";
import { signReddiReceiptV2, hashReddiReceiptV2 } from "@redditech/agent-protocol/receipt-v2";
import { renderMarkdown, type Brief, type Payment } from "../src/brief.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { ed25519Signer, sha256, type BudgetSession, type ProviderOffer } from "../src/rap/budget.ts";
import { fixtureSpecialists, runBrief } from "../src/run.ts";
import { recordingOf } from "../src/runner.ts";
import { DEVNET_FLOOR } from "../src/tariff.ts";
import { RECORDING_FORMAT, type Recording } from "../src/verify/recording.ts";
import { agentAccount, formatUnits, tokenCostUnits, verifyOnline, verifyRecording } from "../src/verify/verify.ts";

const ROOT = join(import.meta.dirname, "..");
const DIR = join(ROOT, "fixtures", "coingecko");
const PROGRAM = "DcfW3CxtZ6GnDU9xgA3sB7X4iFSvKRneYJ2Kvgdj5Ucu";
const MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const RATES = { inputPerMillion: "0.05", outputPerMillion: "0.10" };
const sig = (n: number) => `${n}`.repeat(88); // stands in for a base58 transaction signature

async function fixtureBrief(): Promise<Brief> {
  const c = new CoinGeckoClient(new FixtureTransport(DIR));
  const r = await resolve(c, "ACME");
  if (r.kind !== "candidates") throw new Error("fixture search failed");
  const asset = await confirm(c, r.candidates[0]!, "selection");
  return runBrief(c, asset, { rates: DEVNET_FLOOR, budgetMicro: 1_000_000, specialists: fixtureSpecialists });
}

/**
 * A paid run the way provider-kit records it, signed with throwaway provider
 * keys: one charged call per role, then a failed (uncharged) market retry and a
 * second charged liquidity call so a provider's receipts form a chain.
 */
async function signedRun() {
  const payer = Keypair.generate();
  const budget = Keypair.generate().publicKey.toBase58();
  const createdSlot = "4242";
  const keys = new Map(["market", "liquidity", "safety", "composer"].map((r) => [r, Keypair.generate()]));
  const providers = [...keys].map(([role, k]) => ({ role, url: `https://providers.example/${role}`, payee: k.publicKey.toBase58(), currency: "USDC", ...RATES }));
  const slices = new Map<string, { cost: bigint; inT: bigint; outT: bigint; seq: number; last?: string; reservation: string }>();
  const usage: Array<[string, number, number] | [string, "fail"]> = [
    ["market", 615, 3312], ["liquidity", 1504, 2667], ["safety", 637, 8000], ["market", "fail"], ["composer", 954, 1030], ["liquidity", 400, 120],
  ];
  const calls: Recording["calls"] = [];
  const payments: Payment[] = [];
  for (const u of usage) {
    const role = u[0];
    const key = keys.get(role)!;
    const request = JSON.stringify({ messages: [{ role: "user", content: `${role} pack ${calls.length}` }], max_tokens: 8000, temperature: 0 });
    if (u[1] === "fail") {
      calls.push({ role, status: 502, request, response: '{"error":{"code":"model_unavailable"}}', receipt: null });
      payments.push({ role, provider: key.publicKey.toBase58(), status: 502, inputTokens: 0, outputTokens: 0, cost: "0", receiptVerified: false });
      continue;
    }
    const [, inputTokens, outputTokens] = u as [string, number, number];
    const slice = slices.get(role) ?? { cost: 0n, inT: 0n, outT: 0n, seq: 0, reservation: Keypair.generate().publicKey.toBase58() };
    const charged = tokenCostUnits(RATES, BigInt(inputTokens), BigInt(outputTokens));
    slice.cost += charged; slice.inT += BigInt(inputTokens); slice.outT += BigInt(outputTokens); slice.seq += 1;
    const response = JSON.stringify({
      choices: [{ message: { content: "{}" } }],
      reddi: { metered: { inputTokens, outputTokens, currency: "USDC", budget: { budget, sequence: slice.seq, cost: formatUnits(charged), cumulativeCost: formatUnits(slice.cost) } } },
    });
    const signed = await signReddiReceiptV2({
      schemaVersion: "reddi.receipt.v2",
      providerId: key.publicKey.toBase58(),
      declaredModel: "test/free",
      requestHash: sha256(request),
      responseHash: sha256(response),
      session: {
        escrow: slice.reservation, payer: payer.publicKey.toBase58(), network: "solana-devnet", currency: "USDC", mint: MINT,
        maxAmount: "40000", sequence: String(slice.seq), inputTokens: String(inputTokens), outputTokens: String(outputTokens),
        cumulativeInputTokens: String(slice.inT), cumulativeOutputTokens: String(slice.outT), cumulativeCost: slice.cost.toString(),
        ...(slice.last ? { previousReceiptHash: slice.last } : {}), closed: false,
      },
      budget: { address: budget, createdSlot, reservation: slice.reservation },
      issuedAt: "2026-12-06T12:00:00Z",
    }, ed25519Signer(key));
    slice.last = hashReddiReceiptV2(signed.receipt);
    slices.set(role, slice);
    calls.push({ role, status: 200, request, response, receipt: signed });
    payments.push({ role, provider: key.publicKey.toBase58(), status: 200, inputTokens, outputTokens, cost: formatUnits(charged), receiptVerified: true });
  }
  const brief: Brief = {
    ...(await fixtureBrief()),
    payments: { network: "solana-devnet", budget, openSignature: sig(1), closeSignature: sig(2), total: "160000", currency: "USDC", calls: payments },
  };
  const rec: Recording = {
    format: RECORDING_FORMAT, recordedAt: "2026-12-06T12:05:00Z", network: "solana-devnet", programId: PROGRAM, mint: MINT,
    budget: { address: budget, createdSlot, payer: payer.publicKey.toBase58(), total: "160000", openSignature: sig(1), closeSignature: sig(2) },
    providers, calls, brief, briefMarkdown: renderMarkdown(brief),
  };
  return { rec, payer };
}

const clone = (r: Recording): Recording => JSON.parse(JSON.stringify(r));
const failures = (r: ReturnType<typeof verifyRecording>) => [...r.errors, ...r.calls.flatMap((c) => c.errors.map((e) => `${c.role}#${c.index + 1}: ${e}`))];

test("SC-024-01: a clean recorded run verifies offline and charges recompute from tokens and rates", async () => {
  const { rec } = await signedRun();
  const r = verifyRecording(rec);
  assert.deepEqual(failures(r), []);
  assert.equal(r.ok, true);
  const charged = r.calls.filter((c) => c.status === 200);
  assert.equal(charged.length, 5);
  assert.equal(formatUnits(charged[0]!.chargedUnits), "0.000362", "615 in / 3312 out at 0.05/0.10 per million, as on run 3f139c3f");
  assert.equal(formatUnits(r.totalUnits), "0.001719");
});

test("SC-024-01: the CLI verifies a recording on a fresh checkout with an empty environment", async () => {
  const { rec } = await signedRun();
  const dir = mkdtempSync(join(tmpdir(), "redd-verify-"));
  const file = join(dir, "run.json");
  writeFileSync(file, JSON.stringify(rec));
  const out = spawnSync(process.execPath, ["--import", "tsx", join(ROOT, "src/cli/verify.ts"), file], { env: { PATH: process.env.PATH ?? "" }, encoding: "utf8" });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /PASS {2}market {4}0\.000362 USDC/);
  assert.match(out.stdout, /failed call \(HTTP 502\), not charged/);
  assert.match(out.stdout, /Total charged 0\.001719 USDC over 5 receipt\(s\)/);
  assert.match(out.stdout, /^VERIFIED$/m);
});

test("SC-024-02: an edited charge in the brief fails and names the payment", async () => {
  const { rec } = await signedRun();
  const bad = clone(rec);
  bad.brief.payments!.calls[1]!.cost = "0.000100";
  const r = verifyRecording(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes("payment 2 (liquidity) states 0.000100")), failures(r).join("\n"));
});

test("SC-024-02: the CLI exits non-zero and names the failing receipt", async () => {
  const { rec } = await signedRun();
  const bad = clone(rec);
  bad.calls[2]!.response = bad.calls[2]!.response.replace('"content":"{}"', '"content":"{\\"findings\\":[]}"');
  const dir = mkdtempSync(join(tmpdir(), "redd-verify-"));
  const file = join(dir, "run.json");
  writeFileSync(file, JSON.stringify(bad));
  const out = spawnSync(process.execPath, ["--import", "tsx", join(ROOT, "src/cli/verify.ts"), file], { env: { PATH: process.env.PATH ?? "" }, encoding: "utf8" });
  assert.equal(out.status, 1);
  assert.match(out.stdout, /receipt 3 \(safety\): response_hash_mismatch/);
  assert.match(out.stdout, /^NOT VERIFIED$/m);
});

test("SC-024-02: tampering with any signed figure, the rates or the provider snapshot fails", async () => {
  const { rec } = await signedRun();
  const cases: Array<[string, (r: Recording) => void, RegExp]> = [
    ["receipt cost edited", (r) => { (r.calls[0]!.receipt as { receipt: { session: { cumulativeCost: string } } }).receipt.session.cumulativeCost = "1"; }, /signature_invalid/],
    ["request bytes edited", (r) => { r.calls[0]!.request += " "; }, /request_hash_mismatch/],
    ["published rate edited", (r) => { r.providers[0]!.outputPerMillion = "0.09"; }, /does not match 615 in \/ 3312 out/],
    ["provider swapped", (r) => { r.providers[1]!.payee = Keypair.generate().publicKey.toBase58(); }, /provider_mismatch/],
    ["other Budget", (r) => { r.budget.address = Keypair.generate().publicKey.toBase58(); }, /budget_mismatch/],
    ["markdown edited", (r) => { r.briefMarkdown = r.briefMarkdown.replace("charged 0.000362", "charged 0.000036"); }, /Markdown has no line "- market: 615 in/],
    ["receipt dropped from a chain", (r) => { r.calls.splice(1, 1); r.brief.payments!.calls.splice(1, 1); }, /session chain|expected sequence/],
  ];
  for (const [name, edit, want] of cases) {
    const bad = clone(rec);
    edit(bad);
    const r = verifyRecording(bad);
    assert.equal(r.ok, false, name);
    assert.match(failures(r).join("\n"), want, name);
  }
});

test("SC-024-03: --online confirms the Budget transactions and provider registrations", async () => {
  const { rec } = await signedRun();
  const registered = new Set(rec.providers.map((p) => agentAccount(PROGRAM, p.payee)));
  const rpc = (missing?: string) => async (method: string, params: unknown[]) => {
    if (method === "getSignatureStatuses") return { value: (params[0] as string[]).map((s) => (s === missing ? null : { err: null, confirmationStatus: "finalized" })) };
    if (method === "getAccountInfo") return { value: registered.has(params[0] as string) && params[0] !== missing ? { owner: PROGRAM } : null };
    throw new Error(method);
  };
  const good = await verifyOnline(rec, rpc());
  assert.equal(good.length, 2 + rec.providers.length);
  assert.ok(good.every((c) => c.ok), JSON.stringify(good));
  const noClose = await verifyOnline(rec, rpc(rec.budget.closeSignature));
  assert.ok(noClose.some((c) => c.label === "Budget closed" && !c.ok));
  const unregistered = await verifyOnline(rec, rpc(agentAccount(PROGRAM, rec.providers[2]!.payee)));
  assert.ok(unregistered.some((c) => c.label === "safety registered" && !c.ok));
  // The agent account is the provider-kit PDA ["agent", payee].
  const [pda] = PublicKey.findProgramAddressSync([Buffer.from("agent"), new PublicKey(rec.providers[0]!.payee).toBuffer()], new PublicKey(PROGRAM));
  assert.equal(agentAccount(PROGRAM, rec.providers[0]!.payee), pda.toBase58());
});

test("SC-024-04: the verifier reads no environment or key, and a recording holds no secret", async () => {
  for (const f of [...readdirSync(join(ROOT, "src/verify")).map((n) => `src/verify/${n}`), "src/cli/verify.ts"]) {
    const src = readFileSync(join(ROOT, f), "utf8");
    assert.doesNotMatch(src, /process\.env|KEYPAIR|secretKey|fromSecretKey|homedir/, f);
  }
  // recordingOf takes a live session (which holds the payer and spender keys) and must copy out public data only.
  const { rec, payer } = await signedRun();
  const spender = Keypair.generate();
  const offers = rec.providers.map((p) => ({
    role: p.role, url: p.url, payee: new PublicKey(p.payee), currency: p.currency, programId: new PublicKey(PROGRAM), mint: new PublicKey(MINT),
    reservation: 20000n, minOpenSlotsLeft: 0n, price: RATES, raw: {},
  })) as ProviderOffer[];
  const session = {
    network: "solana-devnet", payer, spender, createdSlot: 4242n,
    calls: rec.calls.map((c) => ({ role: c.role, status: c.status, request: c.request, text: c.response, receipt: c.receipt })),
  } as unknown as BudgetSession;
  const out = recordingOf(session, offers, rec.brief);
  const json = JSON.stringify(out);
  for (const k of [payer, spender]) {
    assert.ok(!json.includes(Buffer.from(k.secretKey).toString("hex")), "no hex secret key");
    assert.ok(!json.includes(JSON.stringify(Array.from(k.secretKey))), "no keypair array");
    assert.ok(!json.includes(Buffer.from(k.secretKey).toString("base64")), "no base64 secret key");
  }
  assert.ok(!json.includes(spender.publicKey.toBase58()), "the spender is not recorded");
  assert.equal(out.budget.payer, payer.publicKey.toBase58());
  assert.deepEqual(failures(verifyRecording(out)), []);
});

const RECORDED = join(ROOT, "fixtures", "runs", "2026-12-06-jup-devnet.json");

test("SC-024-01: the committed devnet recording verifies with no keys", () => {
  const rec = JSON.parse(readFileSync(RECORDED, "utf8")) as Recording;
  const r = verifyRecording(rec);
  assert.deepEqual(failures(r), []);
  assert.equal(rec.network, "solana-devnet");
  assert.equal(r.calls.filter((c) => c.status === 200).length, 4);
  assert.equal(formatUnits(r.totalUnits), rec.brief.payments!.calls.reduce((t, c) => t + Number(c.cost), 0).toFixed(6));
});

test("SC-024-02: an edited charge in the committed recording fails", () => {
  const rec = JSON.parse(readFileSync(RECORDED, "utf8")) as Recording;
  rec.brief.payments!.calls[0]!.cost = "0.000001";
  const r = verifyRecording(rec);
  assert.equal(r.ok, false);
  assert.match(failures(r).join("\n"), /payment 1 \(market\) states 0\.000001/);
});
