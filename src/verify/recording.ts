/**
 * A recorded paid run (#40): everything a judge needs to check its payments
 * offline, and nothing secret. It holds the brief, each provider's published
 * offer as the run saw it (wallet and token rates), the Budget it was paid
 * from, and for every paid call the exact request and response bytes and the
 * provider's signed reddi.receipt.v2. No key, keypair or spender secret is
 * ever written here: only public addresses, signatures and the text exchanged.
 */
import type { Brief } from "../brief.ts";

export const RECORDING_FORMAT = "redd.recorded-run.v1" as const;

export interface RecordedProvider {
  role: string;
  /** The provider's endpoint as hired. */
  url: string;
  /** The provider's wallet: its receipts must verify against this address. */
  payee: string;
  currency: string;
  /** Token rates from the provider's 402 offer, decimal strings per million tokens. */
  inputPerMillion: string;
  outputPerMillion: string;
}

export interface RecordedCall {
  role: string;
  /** HTTP status the provider answered with. Only 200 calls carry a receipt and are charged. */
  status: number;
  /** The exact request body sent (UTF-8). */
  request: string;
  /** The exact response body received (UTF-8). */
  response: string;
  /** The provider's signed receipt, as decoded from x-reddi-provider-receipt. */
  receipt: unknown;
}

export interface Recording {
  format: typeof RECORDING_FORMAT;
  recordedAt: string;
  network: "solana-devnet" | "solana-mainnet-beta";
  /** Escrow program the Budget and the provider registrations live in. */
  programId: string;
  mint: string;
  budget: {
    address: string;
    createdSlot: string;
    /** The researcher's wallet that opened (and closed) the Budget: a public address. */
    payer: string;
    /** What the Budget locked, in base units. */
    total: string;
    openSignature: string;
    closeSignature?: string;
  };
  providers: RecordedProvider[];
  calls: RecordedCall[];
  brief: Brief;
  briefMarkdown: string;
}
