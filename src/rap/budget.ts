/**
 * Buyer side of a RAP pooled Budget for Reddi-REDD (after provider-kit's
 * examples/budget-call.mjs). One Budget, opened by the researcher's wallet with
 * the four REDD payees on its allowlist and a fresh spender key, pays for every
 * specialist call. Each call is signed by the spender; the first call to a
 * provider carries a spender-signed reserve the provider co-signs. Every answer
 * comes with a reddi.receipt.v2 signed by the provider, verified here.
 */
import { digest, type AgentRole, type EventSink } from "../events.ts";
import { createHash, createPrivateKey, hkdfSync, randomBytes, sign as edSign } from "node:crypto";
import { Connection, Keypair, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { verifyReddiReceiptV2 } from "@redditech/agent-protocol/receipt-v2";
import x402 from "@redditech/x402-solana";
import budgets from "@redditech/x402-solana/budget";
import budgetProvider from "@redditech/x402-solana/budget-provider";

const { directPaymentCurrency, SOLANA_GENESIS_HASHES, treasuryTokenAccount } = x402;
const { budgetAddress, closeBudgetInstruction, decodeBudget, openBudgetInstruction } = budgets;
const { budgetRequestHeaders, spenderSignedReserve } = budgetProvider;

export type RapNetwork = "solana-devnet" | "solana-mainnet-beta";

export interface ProviderOffer {
  role: string;
  url: string;
  payee: PublicKey;
  reservation: bigint;
  currency: string;
  programId: PublicKey;
  mint: PublicKey;
  minOpenSlotsLeft: bigint;
  /** Published token rates from the 402 offer, decimal strings per million tokens. */
  price: { inputPerMillion: string; outputPerMillion: string };
  raw: Record<string, unknown>;
}

export interface PaidCall {
  role: string;
  provider: string;
  status: number;
  /** The exact request body sent, kept so a recorded run can be re-checked against its receipt. */
  request: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  /** Charged to the Budget for this call, as the provider reports it: a decimal string in the Budget's currency. */
  cost: string;
  receipt: unknown;
  receiptVerified: boolean;
}

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export function ed25519Signer(keypair: Keypair) {
  const key = createPrivateKey({
    key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), Buffer.from(keypair.secretKey.subarray(0, 32))]),
    format: "der",
    type: "pkcs8",
  });
  return async (message: Uint8Array) => new Uint8Array(edSign(null, Buffer.from(message), key));
}

const endpoint = (url: string) => `${url.replace(/\/+$/, "")}/v1/chat/completions`;

/** Ask a provider for its price and Budget terms without paying (the 402). */
export async function discover(role: string, url: string, network: RapNetwork, fetchImpl: typeof fetch = fetch): Promise<ProviderOffer> {
  const res = await fetchImpl(endpoint(url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "quote" }], max_tokens: 16 }),
  });
  if (res.status !== 402) throw new Error(`${role}: expected 402 with the price, got ${res.status}`);
  const quote = (await res.json()) as { budget?: Record<string, string>; metered?: { currency: string; inputPerMillion?: string; outputPerMillion?: string } };
  const offer = quote.budget;
  if (offer?.scheme !== "budget") throw new Error(`${role}: provider takes no Budgets`);
  if (offer.network !== SOLANA_GENESIS_HASHES[network]) throw new Error(`${role}: provider is on another network`);
  if (!offer.mint || !quote.metered) throw new Error(`${role}: expected a token Budget offer`);
  return {
    role,
    url,
    payee: new PublicKey(offer.payee!),
    reservation: BigInt(offer.reservation!),
    currency: quote.metered.currency,
    programId: new PublicKey(offer.programId!),
    mint: new PublicKey(offer.mint),
    minOpenSlotsLeft: BigInt(offer.minOpenSlotsLeft!),
    price: { inputPerMillion: String(quote.metered.inputPerMillion ?? ""), outputPerMillion: String(quote.metered.outputPerMillion ?? "") },
    raw: offer,
  };
}

/**
 * The Budget's spender key, derived from the payer's secret and the Budget's nonce (#144), so a
 * later request can sign follow-up calls on a Budget left open without storing any secret. Only a
 * holder of the payer key can derive it; the nonce is public (it is in the Budget's address seed).
 */
export function deriveSpender(payer: Keypair, nonce: Uint8Array): Keypair {
  const seed = Buffer.from(hkdfSync("sha256", payer.secretKey, nonce, "reddi-redd/budget-spender/v1", 32));
  return Keypair.fromSeed(seed);
}

/** What a later request needs to keep paying from an open Budget. Nothing in it is secret. */
export interface OpenBudget {
  budget: string;
  createdSlot: string;
  /** Hex of the 16-byte nonce the Budget was opened with. */
  nonce: string;
  total: string;
  openSignature: string;
  /** The last call sequence used per provider role; a provider refuses a sequence it has seen. */
  sequences: Record<string, number>;
}

export class BudgetSession {
  private readonly sequences = new Map<string, number>();
  readonly calls: PaidCall[] = [];
  private constructor(
    readonly connection: Connection,
    readonly network: RapNetwork,
    readonly payer: Keypair,
    readonly spender: Keypair,
    readonly budget: PublicKey,
    readonly createdSlot: bigint,
    readonly offers: ProviderOffer[],
    readonly total: bigint,
    readonly openSignature: string,
    private readonly fetchImpl: typeof fetch,
    readonly nonce: Uint8Array = new Uint8Array(16),
  ) {}

  /** The state to store so a later request can resume this Budget (#144). */
  state(): OpenBudget {
    return {
      budget: this.budget.toBase58(),
      createdSlot: this.createdSlot.toString(),
      nonce: Buffer.from(this.nonce).toString("hex"),
      total: this.total.toString(),
      openSignature: this.openSignature,
      sequences: Object.fromEntries(this.sequences),
    };
  }

  /**
   * Resume a Budget this payer opened earlier and left open (#144). The spender is derived again
   * from the nonce; call sequences carry on from the stored ones. The Budget must still be open
   * on chain: a closed one is refused before any call.
   */
  static async resume(input: { connection: Connection; network: RapNetwork; payer: Keypair; offers: ProviderOffer[]; state: OpenBudget; fetchImpl?: typeof fetch }): Promise<BudgetSession> {
    const { connection, network, payer, offers, state } = input;
    if ((await connection.getGenesisHash()) !== SOLANA_GENESIS_HASHES[network]) throw new Error("RPC endpoint is on another network");
    const nonce = Uint8Array.from(Buffer.from(state.nonce, "hex"));
    if (nonce.length !== 16) throw new Error("stored Budget nonce is not 16 bytes");
    const budget = new PublicKey(state.budget);
    const first = offers[0];
    if (!first) throw new Error("no providers");
    if (!budgetAddress(payer.publicKey, nonce, first.programId).equals(budget)) throw new Error("stored Budget does not belong to this payer");
    const account = await connection.getAccountInfo(budget, "confirmed");
    if (!account) throw new Error("the Budget is closed");
    const session = new BudgetSession(connection, network, payer, deriveSpender(payer, nonce), budget, BigInt(state.createdSlot), offers, BigInt(state.total), state.openSignature, input.fetchImpl ?? fetch, nonce);
    for (const [role, n] of Object.entries(state.sequences)) session.sequences.set(role, n);
    return session;
  }

  private static async send(connection: Connection, payer: Keypair, ix: TransactionInstruction): Promise<string> {
    const latest = await connection.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: payer.publicKey, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }).add(ix);
    tx.sign(payer);
    const signature = await connection.sendRawTransaction(tx.serialize());
    await connection.confirmTransaction({ signature, ...latest }, "confirmed");
    return signature;
  }

  /**
   * Open a Budget only the given providers may join. Total is twice the sum of
   * their reservations so no slice exceeds the per-provider cap, and never more
   * than maxTotal (base units) — the researcher's ceiling.
   */
  static async open(input: {
    connection: Connection;
    network: RapNetwork;
    payer: Keypair;
    offers: ProviderOffer[];
    maxTotal: bigint;
    fetchImpl?: typeof fetch;
  }): Promise<BudgetSession> {
    const { connection, network, payer, offers } = input;
    if ((await connection.getGenesisHash()) !== SOLANA_GENESIS_HASHES[network]) throw new Error("RPC endpoint is on another network");
    const first = offers[0];
    if (!first) throw new Error("no providers");
    for (const o of offers) {
      if (!o.programId.equals(first.programId) || !o.mint.equals(first.mint)) throw new Error("providers disagree on program or currency");
    }
    const currency = directPaymentCurrency(first.currency);
    if (!currency?.tokenProgram) throw new Error(`unsupported currency ${first.currency}`);
    const tokenProgram = new PublicKey(currency.tokenProgram);
    const sum = offers.reduce((s, o) => s + o.reservation, 0n);
    const total = sum * 2n;
    if (total > input.maxTotal) throw new Error(`Budget would need ${total} base units, above the ${input.maxTotal} ceiling`);
    const nonce = randomBytes(16);
    const spender = deriveSpender(payer, nonce);
    const budget = budgetAddress(payer.publicKey, nonce, first.programId);
    const minOpen = offers.reduce((m, o) => (o.minOpenSlotsLeft > m ? o.minOpenSlotsLeft : m), 0n);
    const signature = await BudgetSession.send(connection, payer, openBudgetInstruction({
      programId: first.programId,
      payer: payer.publicKey,
      nonce,
      spender: spender.publicKey,
      judge: null,
      allowlist: offers.map((o) => o.payee),
      openSlots: minOpen * 2n > 18_000n ? minOpen * 2n : 18_000n,
      disputeSlots: 9_000n,
      judgeSlots: 1_500n,
      total,
      token: { mint: first.mint, source: treasuryTokenAccount({ mint: first.mint, tokenProgram }, payer.publicKey), tokenProgram },
    } as Parameters<typeof openBudgetInstruction>[0]));
    const account = await connection.getAccountInfo(budget, "confirmed");
    if (!account) throw new Error("Budget account not found after open");
    const { createdSlot } = decodeBudget(account.data);
    return new BudgetSession(connection, network, payer, spender, budget, createdSlot, offers, total, signature, input.fetchImpl ?? fetch, nonce);
  }

  /** One paid chat completion against a provider, reserving its slice on first use. */
  /** Told about each paid call as it starts and ends, for the run's event stream. */
  onEvent?: EventSink;

  async call(role: string, body: string): Promise<PaidCall> {
    const offer = this.offers.find((o) => o.role === role);
    if (!offer) throw new Error(`no provider for ${role}`);
    const started = Date.now();
    this.onEvent?.({ type: "specialist.request", role: role as AgentRole, provider: offer.payee.toBase58() });
    try {
      const call = await this.callOnce(offer, role, body);
      this.onEvent?.({
        type: "specialist.response",
        role: role as AgentRole,
        provider: call.provider,
        status: call.status,
        ms: Date.now() - started,
        inputTokens: call.inputTokens,
        outputTokens: call.outputTokens,
        costUsdc: call.cost,
        receiptVerified: call.receiptVerified,
        ...(call.receipt ? { receiptDigest: digest(call.receipt) } : {}),
      });
      return call;
    } catch (error) {
      this.onEvent?.({
        type: "specialist.response", role: role as AgentRole, provider: offer.payee.toBase58(), status: 0, ms: Date.now() - started,
        inputTokens: 0, outputTokens: 0, costUsdc: "0", receiptVerified: false, error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private async callOnce(offer: ProviderOffer, role: string, body: string): Promise<PaidCall> {
    const sequence = (this.sequences.get(role) ?? 0) + 1;
    this.sequences.set(role, sequence);
    const sign = ed25519Signer(this.spender);
    const genesisHash = SOLANA_GENESIS_HASHES[this.network];
    const headers = await budgetRequestHeaders(
      { genesisHash, action: "call", budget: this.budget, createdSlot: this.createdSlot, provider: offer.payee, sequence, body },
      sign,
    );
    const post = (extra: Record<string, string>) =>
      this.fetchImpl(endpoint(offer.url), { method: "POST", headers: { "content-type": "application/json", ...headers, ...extra }, body });
    let res = await post({});
    if (res.status === 402) {
      const refusal = (await res.json()) as { error?: { code?: string }; budget?: Record<string, string> };
      if (refusal.error?.code !== "budget_reservation_required" || !refusal.budget) throw new Error(`${role} refused: ${JSON.stringify(refusal.error)}`);
      const { blockhash } = await this.connection.getLatestBlockhash("confirmed");
      const reserve = await spenderSignedReserve({
        offer: refusal.budget as never,
        budget: this.budget,
        createdSlot: this.createdSlot,
        spender: this.spender.publicKey,
        amount: BigInt(refusal.budget.reservation!),
        recentBlockhash: blockhash,
        signWithSpender: sign,
      });
      res = await post({ "x402-budget-reserve": reserve });
    }
    const text = await res.text();
    if (res.status !== 200) {
      const failed: PaidCall = { role, provider: offer.payee.toBase58(), status: res.status, request: body, text, inputTokens: 0, outputTokens: 0, cost: "0", receipt: null, receiptVerified: false };
      this.calls.push(failed);
      return failed;
    }
    const metered = (JSON.parse(text) as { reddi?: { metered?: { inputTokens: number; outputTokens: number; budget?: { cost: string } } } }).reddi?.metered;
    const header = res.headers.get("x-reddi-provider-receipt") ?? "";
    const receipt = header ? JSON.parse(Buffer.from(header, "base64url").toString("utf8")) : null;
    const check = verifyReddiReceiptV2(receipt, { providerId: offer.payee.toBase58(), requestHash: sha256(body), responseHash: sha256(text) });
    const namesBudget = (receipt as { receipt?: { budget?: { address?: string } } } | null)?.receipt?.budget?.address === this.budget.toBase58();
    const call: PaidCall = {
      role,
      provider: offer.payee.toBase58(),
      status: 200,
      request: body,
      text,
      inputTokens: metered?.inputTokens ?? 0,
      outputTokens: metered?.outputTokens ?? 0,
      cost: metered?.budget?.cost ?? "0",
      receipt,
      receiptVerified: check.ok && namesBudget,
    };
    this.calls.push(call);
    return call;
  }

  /** Close the Budget; what no provider reserved returns to the payer now, the rest after the dispute window. */
  async close(): Promise<string> {
    const first = this.offers[0]!;
    const currency = directPaymentCurrency(first.currency)!;
    const tokenProgram = new PublicKey(currency.tokenProgram!);
    return BudgetSession.send(this.connection, this.payer, closeBudgetInstruction({
      programId: first.programId,
      budget: this.budget,
      createdSlot: this.createdSlot,
      signer: this.payer.publicKey,
      payer: this.payer.publicKey,
      token: { mint: first.mint, refund: treasuryTokenAccount({ mint: first.mint, tokenProgram }, this.payer.publicKey), tokenProgram },
    } as Parameters<typeof closeBudgetInstruction>[0]));
  }
}
