/**
 * One brief run, from a confirmed asset to a finished Brief, emitting the event
 * stream as it goes. Shared by the CLI and the web app so both tell the same story.
 */
import { Connection, type Keypair } from "@solana/web3.js";
import { renderMarkdown, type Brief, type PaymentRecord } from "./brief.ts";
import type { CoinGeckoClient } from "./evidence/coingecko.ts";
import type { ConfirmedAsset } from "./evidence/types.ts";
import { roleForEndpoint, redact, usdc, type EventSink } from "./events.ts";
import { BudgetSession, discover, type OpenBudget, type RapNetwork } from "./rap/budget.ts";
import { runBrief } from "./run.ts";
import { IDLE_CLOSE_MINUTES } from "./deeper.ts";
import { rapSpecialists } from "./specialists/rap.ts";
import { DEVNET_FLOOR } from "./tariff.ts";
import type { MintReader } from "./equity/mint.ts";
import { RECORDING_FORMAT, type Recording } from "./verify/recording.ts";
import { signedReceipt } from "./receipts.ts";
import type { IndependentSources } from "./verify/sources.ts";

export const PAID_ROLES = ["market", "liquidity", "safety", "composer"] as const;

/** Forward each upstream CoinGecko request to the event stream, attributed to the role it feeds. */
export function watchCoinGecko(client: CoinGeckoClient, emit: EventSink): void {
  client.onCall = (path, status, ms) => emit({ type: "coingecko.call", role: roleForEndpoint(path), endpoint: path, status, ms });
}

/** Keyless run: local fixture specialists, no Budget, no charge. */
export async function runLocalBrief(client: CoinGeckoClient, asset: ConfirmedAsset, emit: EventSink, budgetMicro = 1_000_000, sources?: IndependentSources): Promise<Brief> {
  try {
    const brief = await runBrief(client, asset, { rates: DEVNET_FLOOR, budgetMicro, events: emit, ...(sources ? { sources } : {}) });
    emit({ type: "run.finished", ok: true, totalChargedUsdc: "0.000000" });
    return brief;
  } catch (error) {
    emit({ type: "run.finished", ok: false, error: redact(error instanceof Error ? error.message : String(error)), totalChargedUsdc: "0.000000" });
    throw error;
  }
}

export interface PaidRunInput {
  client: CoinGeckoClient;
  asset: ConfirmedAsset;
  /** Origin of the REDD providers, e.g. https://reddi-redd-providers-devnet.vercel.app */
  origin: string;
  network: RapNetwork;
  rpcUrl: string;
  payer: Keypair;
  /** The most the Budget may lock, in base units. */
  maxTotal: bigint;
  emit: EventSink;
  log?: (line: string) => void;
  /** Given the run's recording (#40) when the brief is done: public data only, for `npm run verify`. */
  record?: (recording: Recording) => void;
  /** Reads the asset's mint on Solana mainnet so the brief cites its authorities on chain (#58). */
  mintReader?: MintReader;
  /** Free sources independent of CoinGecko for the cross-check (#99). */
  sources?: IndependentSources;
  /**
   * Leave the Budget open after a brief that finished, for paid Go deeper follow-ups (#144), and
   * hand its state here. A run that failed still closes its Budget at once.
   */
  keepOpen?: (state: OpenBudget) => void;
}

/** Paid run: open a RAP Budget, hire the four providers, close the Budget, attach the payment record. */
export async function runPaidBrief(input: PaidRunInput): Promise<Brief> {
  const { client, asset, network, emit } = input;
  const log = input.log ?? (() => {});
  const base = input.origin.replace(/\/+$/, "");
  const offers = await Promise.all(PAID_ROLES.map((r) => discover(r, `${base}/${r}`, network)));
  log(`Providers: ${offers.map((o) => `${o.role} ${o.payee.toBase58()} (slice ${o.reservation})`).join("; ")}`);
  const session = await BudgetSession.open({ connection: new Connection(input.rpcUrl, "confirmed"), network, payer: input.payer, offers, maxTotal: input.maxTotal });
  session.onEvent = emit;
  emit({ type: "budget.opened", budget: session.budget.toBase58(), signature: session.openSignature, totalUsdc: usdc(session.total), currency: offers[0]!.currency });
  log(`Budget ${session.budget.toBase58()} opened: ${session.openSignature}`);
  let brief: Brief | undefined;
  let failure: unknown;
  try {
    brief = await runBrief(client, asset, { rates: DEVNET_FLOOR, budgetMicro: Number(session.total), specialists: rapSpecialists(session, asset), events: emit, ...(input.mintReader ? { mintReader: input.mintReader } : {}), ...(input.sources ? { sources: input.sources } : {}) });
  } catch (error) {
    failure = error;
  }
  let closeSignature: string | undefined;
  const keep = input.keepOpen && !failure && brief;
  if (keep) {
    input.keepOpen!(session.state());
    emit({ type: "budget.kept", budget: session.budget.toBase58(), idleCloseMinutes: IDLE_CLOSE_MINUTES });
    log(`Budget ${session.budget.toBase58()} left open for Go deeper until Finalise`);
  } else try {
    closeSignature = await session.close();
    emit({ type: "budget.closed", signature: closeSignature });
    log(`Budget closed: ${closeSignature}`);
  } catch (error) {
    log(`Budget close failed; close it in the RAP app: ${redact(error instanceof Error ? error.message : String(error))}`);
  }
  const payments: PaymentRecord = {
    network,
    budget: session.budget.toBase58(),
    openSignature: session.openSignature,
    ...(closeSignature ? { closeSignature } : {}),
    total: session.total.toString(),
    currency: offers[0]!.currency,
    calls: session.calls.map(({ role, provider, status, inputTokens, outputTokens, cost, receiptVerified, receipt }) => {
      const signed = signedReceipt(receipt, provider);
      return { role, provider, status, inputTokens, outputTokens, cost, receiptVerified, ...(signed ? { receipt: signed } : {}) };
    }),
  };
  const charged = payments.calls.reduce((t, c) => t + Number(c.cost), 0).toFixed(6);
  if (failure || !brief) {
    emit({ type: "run.finished", ok: false, error: redact(failure instanceof Error ? failure.message : String(failure)), totalChargedUsdc: charged });
    throw failure;
  }
  emit({ type: "run.finished", ok: true, totalChargedUsdc: charged });
  const paid: Brief = { ...brief, payments };
  input.record?.(recordingOf(session, offers, paid));
  return paid;
}

/** Everything `npm run verify` needs and nothing secret: no payer or spender key is read here. */
export function recordingOf(session: BudgetSession, offers: Awaited<ReturnType<typeof discover>>[], brief: Brief): Recording {
  const first = offers[0]!;
  const p = brief.payments!;
  return {
    format: RECORDING_FORMAT,
    recordedAt: new Date().toISOString(),
    network: session.network,
    programId: first.programId.toBase58(),
    mint: first.mint.toBase58(),
    budget: {
      address: p.budget,
      createdSlot: session.createdSlot.toString(),
      payer: session.payer.publicKey.toBase58(),
      total: p.total,
      openSignature: p.openSignature,
      ...(p.closeSignature ? { closeSignature: p.closeSignature } : {}),
    },
    providers: offers.map((o) => ({ role: o.role, url: o.url, payee: o.payee.toBase58(), currency: o.currency, ...o.price })),
    calls: session.calls.map((c) => ({ role: c.role, status: c.status, request: c.request, response: c.text, receipt: c.receipt })),
    brief,
    briefMarkdown: renderMarkdown(brief),
  };
}
