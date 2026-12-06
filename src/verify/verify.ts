/**
 * Check a recorded paid run with no keys and no funds (#40).
 *
 * Offline, for every charged call: the provider's signature verifies against
 * the wallet in the run's provider snapshot; the receipt's request and
 * response hashes match the recorded bytes; it names the recorded Budget, its
 * opening and payer; each provider's receipts form one unbroken session
 * chain; and the charge (this receipt's cumulative cost minus the previous
 * one) equals the tokens it states priced at the provider's published rates.
 * Then the brief's Payments record and its Markdown must state the same
 * figures, and the total must fit inside the Budget.
 *
 * Online (optional), over public JSON-RPC only: the Budget's open and close
 * transactions are on chain without error, and each provider's wallet has a
 * registration (agent account) in the escrow program.
 *
 * Reads nothing from the environment and accepts no key.
 */
import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { verifyReddiReceiptV2, verifyReddiReceiptV2Session, type ReddiReceiptV2, type ReddiReceiptV2Currency } from "@redditech/agent-protocol/receipt-v2";
import { RECORDING_FORMAT, type Recording, type RecordedProvider } from "./recording.ts";

const DECIMALS = 6;
const MILLION = 1_000_000n;

export interface CallCheck {
  index: number;
  role: string;
  provider: string;
  status: number;
  inputTokens: number;
  outputTokens: number;
  /** Charged, in base units, as the receipt chain states it. */
  chargedUnits: bigint;
  /** What the published rates give for the stated tokens. */
  expectedUnits: bigint;
  signatureValid: boolean;
  errors: string[];
}

export interface OnlineCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface VerifyResult {
  ok: boolean;
  network: string;
  budget: string;
  currency: string;
  calls: CallCheck[];
  totalUnits: bigint;
  /** Problems not tied to one call: brief record, Markdown, totals. */
  errors: string[];
  online?: OnlineCheck[];
}

export const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Decimal string to base units, exactly; undefined if it has more decimals than the currency or is not a plain decimal. */
export function decimalUnits(value: string, decimals = DECIMALS): bigint | undefined {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!m) return undefined;
  const frac = m[2] ?? "";
  if (frac.length > decimals) return undefined;
  return BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
}

export function formatUnits(units: bigint, decimals = DECIMALS): string {
  const s = units.toString().padStart(decimals + 1, "0");
  return `${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
}

/** Cost of tokens at per-million rates, rounded up to a whole base unit, as the RAP meter charges. */
export function tokenCostUnits(p: Pick<RecordedProvider, "inputPerMillion" | "outputPerMillion">, inputTokens: bigint, outputTokens: bigint): bigint {
  const i = decimalUnits(p.inputPerMillion);
  const o = decimalUnits(p.outputPerMillion);
  if (i === undefined || o === undefined) throw new Error("rate is not a decimal in the currency's units");
  return (inputTokens * i + outputTokens * o + MILLION - 1n) / MILLION;
}

function meteredOf(response: string): { inputTokens?: number; outputTokens?: number; cost?: string } {
  try {
    const m = (JSON.parse(response) as { reddi?: { metered?: { inputTokens?: number; outputTokens?: number; budget?: { cost?: string } } } }).reddi?.metered;
    return { inputTokens: m?.inputTokens, outputTokens: m?.outputTokens, cost: m?.budget?.cost };
  } catch {
    return {};
  }
}

export function verifyRecording(rec: Recording): VerifyResult {
  const errors: string[] = [];
  const result: VerifyResult = {
    ok: false,
    network: rec.network,
    budget: rec.budget?.address ?? "?",
    currency: rec.providers?.[0]?.currency ?? "USDC",
    calls: [],
    totalUnits: 0n,
    errors,
  };
  if (rec.format !== RECORDING_FORMAT) {
    errors.push(`not a ${RECORDING_FORMAT} recording`);
    return result;
  }
  const byRole = new Map(rec.providers.map((p) => [p.role, p]));
  // Previous cumulative cost per provider slice, to turn running totals into per-call charges.
  const chains = new Map<string, { receipts: unknown[]; lastCost: bigint }>();

  rec.calls.forEach((call, index) => {
    const provider = byRole.get(call.role);
    const check: CallCheck = {
      index, role: call.role, provider: provider?.payee ?? "?", status: call.status,
      inputTokens: 0, outputTokens: 0, chargedUnits: 0n, expectedUnits: 0n, signatureValid: false, errors: [],
    };
    result.calls.push(check);
    if (!provider) {
      check.errors.push(`no published offer for role ${call.role} in the provider snapshot`);
      return;
    }
    if (call.status !== 200) {
      if (call.receipt) check.errors.push("a failed call carries a receipt");
      return; // not charged; the brief must say so (checked below)
    }
    const v = verifyReddiReceiptV2(call.receipt, {
      providerId: provider.payee,
      requestHash: sha256(call.request),
      responseHash: sha256(call.response),
      budget: { address: rec.budget.address, createdSlot: rec.budget.createdSlot },
      session: { payer: rec.budget.payer, network: rec.network, currency: provider.currency as ReddiReceiptV2Currency, mint: rec.mint },
    });
    if (!v.ok) {
      check.signatureValid = !v.errors.some((e) => e.code === "signature_invalid" || e.code === "malformed_proof" || e.code === "malformed_receipt");
      for (const e of v.errors) check.errors.push(`${e.code}: ${e.message}`);
      return;
    }
    check.signatureValid = true;
    const receipt: ReddiReceiptV2 = v.receipt;
    const s = receipt.session!;
    check.inputTokens = Number(s.inputTokens);
    check.outputTokens = Number(s.outputTokens);
    const chain = chains.get(provider.payee) ?? { receipts: [], lastCost: 0n };
    chain.receipts.push(call.receipt);
    const cumulative = BigInt(s.cumulativeCost);
    check.chargedUnits = cumulative - chain.lastCost;
    chain.lastCost = cumulative;
    chains.set(provider.payee, chain);

    const full = tokenCostUnits(provider, BigInt(s.inputTokens), BigInt(s.outputTokens));
    // A slice never pays past its reservation: the meter caps the last call at what is left.
    const left = BigInt(s.maxAmount) - (cumulative - check.chargedUnits);
    check.expectedUnits = full < left ? full : left;
    if (check.chargedUnits !== check.expectedUnits) {
      check.errors.push(`charge ${formatUnits(check.chargedUnits)} does not match ${s.inputTokens} in / ${s.outputTokens} out tokens at ${provider.inputPerMillion}/${provider.outputPerMillion} per million (${formatUnits(check.expectedUnits)})`);
    }
    const metered = meteredOf(call.response);
    if (metered.inputTokens !== check.inputTokens || metered.outputTokens !== check.outputTokens) {
      check.errors.push("the response's metered tokens differ from the signed receipt");
    }
    if (metered.cost === undefined || decimalUnits(metered.cost) !== check.chargedUnits) {
      check.errors.push("the response's stated cost differs from the signed charge");
    }
    result.totalUnits += check.chargedUnits;
  });

  for (const [payee, chain] of chains) {
    const v = verifyReddiReceiptV2Session(chain.receipts, { providerId: payee });
    if (!v.ok) errors.push(`provider ${payee}: receipts do not form one session chain (${v.errors.map((e) => e.message).join("; ")})`);
  }

  // The brief must state what the receipts prove.
  const pay = rec.brief?.payments;
  if (!pay) {
    errors.push("the brief has no Payments record");
  } else {
    if (pay.budget !== rec.budget.address) errors.push("the brief names a different Budget");
    if (pay.network !== rec.network) errors.push("the brief names a different network");
    if (pay.calls.length !== rec.calls.length) errors.push(`the brief lists ${pay.calls.length} payments for ${rec.calls.length} recorded calls`);
    pay.calls.forEach((p, i) => {
      const c = result.calls[i];
      if (!c) return;
      const stated = decimalUnits(p.cost);
      const where = `the brief's payment ${i + 1} (${p.role})`;
      if (p.role !== c.role || p.status !== c.status) errors.push(`${where} is for a different call`);
      else if (stated !== c.chargedUnits) errors.push(`${where} states ${p.cost}, the receipt charged ${formatUnits(c.chargedUnits)}`);
      else if (c.status === 200 && (p.inputTokens !== c.inputTokens || p.outputTokens !== c.outputTokens)) errors.push(`${where} states other token counts than its receipt`);
      if (c.status === 200 && p.status === 200) {
        const line = `- ${p.role}: ${c.inputTokens} in / ${c.outputTokens} out tokens, charged ${formatUnits(c.chargedUnits)} ${pay.currency}`;
        if (!rec.briefMarkdown.includes(line)) errors.push(`the brief's Markdown has no line "${line}"`);
      }
    });
  }
  const total = /^\d+$/.test(rec.budget.total ?? "") ? BigInt(rec.budget.total) : undefined;
  if (total === undefined) errors.push("the recording states no Budget total");
  else if (result.totalUnits > total) errors.push(`charges ${formatUnits(result.totalUnits)} exceed the Budget's ${formatUnits(total)}`);

  result.ok = errors.length === 0 && result.calls.every((c) => c.errors.length === 0);
  return result;
}

export const PUBLIC_RPC = { "solana-devnet": "https://api.devnet.solana.com", "solana-mainnet-beta": "https://api.mainnet-beta.solana.com" } as const;

/** The agent (registration) account of a provider wallet in the escrow program. */
export function agentAccount(programId: string, payee: string): string {
  return PublicKey.findProgramAddressSync([Buffer.from("agent"), new PublicKey(payee).toBuffer()], new PublicKey(programId))[0].toBase58();
}

type Rpc = (method: string, params: unknown[]) => Promise<unknown>;

export function jsonRpc(url: string, fetchImpl: typeof fetch = fetch): Rpc {
  return async (method, params) => {
    const res = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
    const body = (await res.json()) as { result?: unknown; error?: { message?: string } };
    if (body.error) throw new Error(`${method}: ${body.error.message ?? "error"}`);
    return body.result;
  };
}

/** Confirm on chain what the recording says happened there. */
export async function verifyOnline(rec: Recording, rpc: Rpc): Promise<OnlineCheck[]> {
  const out: OnlineCheck[] = [];
  const sigs = [["Budget opened", rec.budget.openSignature], ["Budget closed", rec.budget.closeSignature]] as const;
  const wanted = sigs.filter(([, s]) => s) as Array<readonly [string, string]>;
  if (!rec.budget.closeSignature) out.push({ label: "Budget closed", ok: false, detail: "the recording has no close transaction" });
  try {
    const st = (await rpc("getSignatureStatuses", [wanted.map(([, s]) => s), { searchTransactionHistory: true }])) as { value: Array<{ err: unknown; confirmationStatus?: string } | null> };
    wanted.forEach(([label, sig], i) => {
      const s = st.value[i];
      out.push({ label, ok: !!s && s.err === null, detail: s ? `${sig} ${s.confirmationStatus ?? "found"}${s.err === null ? "" : `, failed: ${JSON.stringify(s.err)}`}` : `${sig} not found` });
    });
  } catch (e) {
    for (const [label] of wanted) out.push({ label, ok: false, detail: `RPC error: ${(e as Error).message}` });
  }
  for (const p of rec.providers) {
    const label = `${p.role} registered`;
    try {
      const pda = agentAccount(rec.programId, p.payee);
      const info = (await rpc("getAccountInfo", [pda, { encoding: "base64", commitment: "confirmed" }])) as { value: { owner: string } | null };
      const ok = !!info.value && info.value.owner === rec.programId;
      out.push({ label, ok, detail: ok ? `agent account ${pda}` : `no agent account ${pda} for ${p.payee}` });
    } catch (e) {
      out.push({ label, ok: false, detail: `RPC error: ${(e as Error).message}` });
    }
  }
  return out;
}
