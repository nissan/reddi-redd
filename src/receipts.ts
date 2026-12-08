import { canonicalizeReddiReceiptV2, type ReddiReceiptV2 } from "@redditech/agent-protocol/receipt-v2";
import type { SignedReceipt } from "./brief.ts";

/**
 * The bytes a provider signed, for the reader to verify in the browser (#42). The
 * signature is checked there against `provider`, the payee key from the provider's
 * published offer, not against whatever key the receipt names.
 */
export function signedReceipt(signed: unknown, provider: string): SignedReceipt | undefined {
  const r = signed as { receipt?: ReddiReceiptV2; proof?: { signature?: unknown } } | null;
  if (!r?.receipt || typeof r.proof?.signature !== "string") return undefined;
  try {
    return { canonical: canonicalizeReddiReceiptV2(r.receipt), signature: r.proof.signature, providerId: provider };
  } catch {
    return undefined;
  }
}
