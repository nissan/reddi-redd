/**
 * Buy CoinGecko data per call over x402 on Solana (issue #29).
 *
 * CoinGecko serves a subset of endpoints under /api/v3/x402 with no API key: the first
 * request answers 402 with payment requirements, the client pays in USDC and retries.
 * This transport refuses anything outside a fixed policy before a payment is created,
 * enforces a per-call ceiling, a run total, a call cap and a kill switch, and records the
 * settlement transaction on the response so the evidence can show how the data was paid for.
 */
import { wrapFetchWithPayment, x402Client, decodePaymentResponseHeader } from "@x402/fetch";
import type { PaymentRequirements, SchemeNetworkClient } from "@x402/fetch";
import type { DataPayment } from "./types.ts";
import { digestOf, type ApiResponse, type Transport } from "./transport.ts";

export const SOLANA_MAINNET = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
export const USDC_MAINNET = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const X402_BASE = "https://pro-api.coingecko.com/api/v3/x402";

/** Endpoints CoinGecko offers over x402 (CoinGecko x402 guide, read 5 Dec 2026). */
const X402_PATHS = [
  /^\/simple\/price$/,
  /^\/onchain\/simple\/networks\/[^/]+\/token_price\/[^/]+$/,
  /^\/onchain\/networks\/[^/]+\/tokens\/[^/]+$/,
  /^\/onchain\/networks\/[^/]+\/trending_pools$/,
  /^\/onchain\/search\/pools$/,
];
export const servedOverX402 = (path: string) => X402_PATHS.some((r) => r.test(path));

export interface X402Policy {
  /** Most a single call may cost, in micro-USDC. CoinGecko's price on 26 Oct 2026 was 5,000 (0.005 USDC). */
  maxPerCallMicro: bigint;
  /** Most this run may spend in total, in micro-USDC. */
  maxTotalMicro: bigint;
  maxCalls: number;
  /** Returns a reason when paid calls must stop (for example REDD_X402_KILL=1). */
  killSwitch?: () => string | undefined;
}

export interface Ledger {
  calls: number;
  spentMicro: bigint;
  payments: DataPayment[];
}

/** Why a payment requirement is refused, or undefined when it may be paid. Pure, so it is tested directly. */
export function refusal(req: Pick<PaymentRequirements, "scheme" | "network" | "asset" | "amount" | "payTo">, policy: X402Policy, ledger: Ledger): string | undefined {
  const kill = policy.killSwitch?.();
  if (kill) return `kill switch: ${kill}`;
  if (req.scheme !== "exact") return `scheme ${req.scheme} is not "exact"`;
  if (req.network !== SOLANA_MAINNET) return `network ${req.network} is not Solana mainnet`;
  if (req.asset !== USDC_MAINNET) return `asset ${req.asset} is not mainnet USDC`;
  let amount: bigint;
  try {
    amount = BigInt(req.amount);
  } catch {
    return `amount ${req.amount} is not an integer`;
  }
  if (amount <= 0n) return "amount is not positive";
  if (amount > policy.maxPerCallMicro) return `amount ${amount} exceeds the per-call ceiling ${policy.maxPerCallMicro}`;
  if (ledger.calls >= policy.maxCalls) return `call cap ${policy.maxCalls} reached`;
  if (ledger.spentMicro + amount > policy.maxTotalMicro) return `run total would exceed ${policy.maxTotalMicro} micro-USDC (spent ${ledger.spentMicro})`;
  if (!req.payTo) return "no payTo address";
  return undefined;
}

export interface X402TransportOptions {
  /** The scheme client that signs Solana payments (ExactSvmScheme in production, a stub in tests). */
  scheme: SchemeNetworkClient;
  policy: X402Policy;
  base?: string;
  fetchImpl?: typeof fetch;
  /** Keyed transport for endpoints CoinGecko does not serve over x402. Without it they are refused. */
  fallback?: Transport;
}

/** Transport whose responses for x402 endpoints carry a payment record. */
export class X402Transport implements Transport {
  readonly ledger: Ledger = { calls: 0, spentMicro: 0n, payments: [] };
  private readonly base: string;
  private readonly paidFetch: typeof fetch;
  private lastRefusal: string | undefined;
  private pending: PaymentRequirements | undefined;

  constructor(private readonly opts: X402TransportOptions) {
    this.base = opts.base ?? X402_BASE;
    const client = new x402Client()
      .register("solana:*", opts.scheme)
      // Library spend controls stay on as a second guard: only mainnet USDC, capped per payment.
      .setSpendControls({
        maxAmountPerPayment: false,
        allowedAssets: [{ network: SOLANA_MAINNET, asset: USDC_MAINNET, maxAmountPerPayment: opts.policy.maxPerCallMicro.toString() }],
      })
      .registerPolicy((_v, reqs) => {
        const ok = reqs.filter((r) => {
          const why = refusal(r, opts.policy, this.ledger);
          if (why) this.lastRefusal = why;
          return !why;
        });
        return ok;
      })
      .onBeforePaymentCreation(async ({ selectedRequirements }) => {
        const why = refusal(selectedRequirements, opts.policy, this.ledger);
        if (why) {
          this.lastRefusal = why;
          return { abort: true, reason: why };
        }
        // Count the call before signing so a crash cannot pay twice past the cap.
        this.ledger.calls += 1;
        this.ledger.spentMicro += BigInt(selectedRequirements.amount);
        this.pending = selectedRequirements;
        return undefined;
      });
    this.paidFetch = wrapFetchWithPayment(opts.fetchImpl ?? fetch, client);
  }

  async get(path: string, query: Record<string, string> = {}): Promise<ApiResponse & { payment?: DataPayment }> {
    if (!servedOverX402(path)) {
      if (this.opts.fallback) return this.opts.fallback.get(path, query);
      return this.refused(`${path} is not offered over x402`, 404);
    }
    const url = `${this.base}${path}${Object.keys(query).length ? "?" + new URLSearchParams(query) : ""}`;
    this.lastRefusal = undefined;
    this.pending = undefined;
    let res: Response;
    try {
      res = await this.paidFetch(url, { headers: { accept: "application/json" } });
    } catch (error) {
      const reason = this.lastRefusal ?? (error instanceof Error ? error.message : String(error));
      return this.refused(reason, 402);
    }
    const retrievedAt = new Date().toISOString();
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { unparsed: true };
    }
    let payment: DataPayment | undefined;
    const header = res.headers.get("PAYMENT-RESPONSE") ?? res.headers.get("X-PAYMENT-RESPONSE");
    const pending = this.pending as PaymentRequirements | undefined;
    if (pending) {
      let settle: { transaction?: string; network?: string; success?: boolean } | undefined;
      if (header) {
        try {
          settle = decodePaymentResponseHeader(header) as typeof settle;
        } catch {
          settle = undefined;
        }
      }
      payment = {
        scheme: "x402",
        network: settle?.network ?? pending.network,
        asset: pending.asset,
        amount: pending.amount,
        payTo: pending.payTo,
        ...(settle?.transaction ? { transaction: settle.transaction } : {}),
      };
      this.ledger.payments.push(payment);
    }
    if (res.status === 402 && this.lastRefusal) return this.refused(this.lastRefusal, 402);
    return { status: res.status, body, retrievedAt, digest: digestOf(body), synthetic: false, ...(payment ? { payment } : {}) };
  }

  private refused(reason: string, status: number): ApiResponse {
    const body = { error: { status, message: `x402 refused: ${reason}` } };
    return { status, body, retrievedAt: new Date().toISOString(), digest: digestOf(body), synthetic: false };
  }
}

/** Policy from the environment. Defaults are deliberately small; the owner sets the real ceiling. */
export function policyFromEnv(env: NodeJS.ProcessEnv = process.env): X402Policy {
  const micro = (v: string | undefined, d: string) => BigInt(Math.round(Number(v ?? d) * 1e6));
  return {
    maxPerCallMicro: micro(env.REDD_X402_MAX_PER_CALL_USDC, "0.005"),
    maxTotalMicro: micro(env.REDD_X402_MAX_TOTAL_USDC, "0.05"),
    maxCalls: Number(env.REDD_X402_MAX_CALLS ?? "10"),
    killSwitch: () => (env.REDD_X402_KILL ? "REDD_X402_KILL is set" : undefined),
  };
}
