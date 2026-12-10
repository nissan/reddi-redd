/**
 * The run's event stream (issue #33): one typed, timestamped record per hop, shared
 * by the CLI and the web view so the animation and the brief come from the same run.
 * Events are stored and replayed, so they never carry keys, keypairs, RPC URLs with
 * keys, or model payloads: only what a judge may see.
 */
import { createHash } from "node:crypto";

export type Settlement = "solana-devnet" | "solana-mainnet-beta" | "none";

export type RunEvent =
  | { type: "run.started"; mode: "live" | "fixture"; settlement: Settlement; data: "coingecko-live" | "coingecko-fixture"; query: string; kind?: "token" | "stock" }
  | { type: "asset.confirmed"; mint: string; name: string; symbol: string }
  | { type: "plan.quoted"; steps: Array<{ role: string; reason: string }>; quoteUsdc: string; decisions: string[] }
  | { type: "budget.opened"; budget: string; signature: string; totalUsdc: string; currency: string }
  | { type: "coingecko.call"; role: Role; endpoint: string; status: number; ms: number; x402?: { amountUsdc: string; signature: string } }
  | { type: "specialist.request"; role: AgentRole; provider: string }
  | {
      type: "specialist.response";
      role: AgentRole;
      provider: string;
      status: number;
      ms: number;
      inputTokens: number;
      outputTokens: number;
      costUsdc: string;
      receiptVerified: boolean;
      receiptDigest?: string;
      error?: string;
    }
  /** failed: the specialist gave no usable answer at all (as opposed to the checker withholding a sentence). */
  | { type: "findings.checked"; role: AgentRole; passed: number; withheld: number; reasons: string[]; failed?: boolean }
  /** The Researcher recomputed this role's CoinGecko figures from free independent sources (#99). */
  | { type: "crosscheck.done"; role: "market" | "liquidity" | "safety"; sources: string[]; aligned: number; drift: number; conflict: number; unverified: number; ms: number }
  | { type: "keys.traced"; controls: number; exposedKeys: number; minForged: string }
  | { type: "summary.checked"; status: "ok" | "withheld"; reasons: string[]; failed?: boolean }
  | { type: "budget.closed"; signature: string }
  /** The Budget stays open after the brief for paid Go deeper follow-ups until Finalise (#144). */
  | { type: "budget.kept"; budget: string; idleCloseMinutes: number }
  /** Stock comparison (issue #57): one mint account read from Solana mainnet, no payment. */
  | { type: "mint.read"; mint: string; found: boolean; ms: number }
  | { type: "wrappers.compared"; rwaId: string; name: string; symbol: string; wrappers: WrapperRow[]; closest: string | null; passed: number; withheld: number; reasons: string[] }
  | { type: "run.finished"; ok: boolean; error?: string; totalChargedUsdc: string }
  /**
   * The Researcher composed the brief UI and returned it to the browser (#87). Not stored:
   * the web API derives it from the finished run when it serves the brief (src/delivery.ts).
   */
  | { type: "brief.delivered"; format: "view" | "markdown"; answers: number; sentences: number; figures: number; receipts: number };

/** One Solana wrapper of a tokenized stock as the run view shows it; null means CoinGecko had no figure. */
export interface WrapperRow {
  symbol: string;
  mint: string;
  issuer: string | null;
  priceUsd: number | null;
  gapBps: number | null;
  reserveUsd: number | null;
  rank: number | null;
  thin: boolean;
  paused: boolean;
  controls: string;
  evidence: string[];
}

export type AgentRole = "market" | "liquidity" | "safety" | "composer";
export type Role = AgentRole | "planner";

export type Stamped = RunEvent & { seq: number; at: string };
export type EventSink = (e: RunEvent) => void;

/** Collects events with a sequence number and wall-clock time; forwards each to listeners. */
export class EventLog {
  readonly events: Stamped[] = [];
  private readonly listeners: Array<(e: Stamped) => void> = [];
  constructor(private readonly now: () => Date = () => new Date()) {}
  readonly emit: EventSink = (e) => {
    const stamped = { ...redactEvent(e), seq: this.events.length + 1, at: this.now().toISOString() } as Stamped;
    this.events.push(stamped);
    for (const l of this.listeners) l(stamped);
  };
  on(l: (e: Stamped) => void): void {
    this.listeners.push(l);
  }
}

/** Which specialist's evidence a CoinGecko endpoint feeds, for drawing the edge. */
export function roleForEndpoint(path: string): Role {
  if (/\/top_holders$|\/info$|\/holders_chart$/.test(path)) return "safety";
  if (/\/pools$/.test(path) && !path.startsWith("/onchain/search")) return "liquidity";
  // Issue #113: one pool, its liquidity events, token trades and top traders feed Liquidity.
  if (/^\/onchain\/networks\/[^/]+\/pools\/[^/]+(\/liquidity_events)?$|\/tokens\/[^/]+\/(trades|top_traders)$/.test(path)) return "liquidity";
  if (/^\/coins\/markets|^\/coins\/[^/]+\/contract\//.test(path)) return "market";
  // Token data, trend, supply breakdown, tickers, insights and the global backdrop feed Market.
  if (/^\/onchain\/networks\/[^/]+\/tokens\/[^/]+(\/ohlcv\/day)?$|^\/coins\/[^/]+\/(market_chart|supply_breakdown|tickers)$|^\/insights$|^\/global$/.test(path)) return "market";
  return "planner";
}

const SECRET_PATTERNS: RegExp[] = [
  /([?&](?:api[-_]?key|x_cg_(?:pro|demo)_api_key|token|key)=)[^&\s"')]+/gi,
  /(x-cg-(?:pro|demo)-api-key["':\s]+)[^"',\s}]+/gi,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]+/g,
  /(sk-or-v1-)[A-Za-z0-9]+/g,
];

/** Remove anything that looks like a credential from text that may reach a stored event or a brief. */
export function redact(text: string): string {
  let out = text;
  for (const p of SECRET_PATTERNS) out = out.replace(p, "$1[redacted]");
  // A 64-byte keypair serialised as a JSON number array.
  out = out.replace(/\[(?:\s*\d{1,3}\s*,){63}\s*\d{1,3}\s*\]/g, "[redacted keypair]");
  return out;
}

function redactEvent<T>(value: T): T {
  if (typeof value === "string") return redact(value) as T;
  if (Array.isArray(value)) return value.map(redactEvent) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactEvent(v)])) as T;
  return value;
}

export function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 16);
}

/** Base units (1e-6) to a decimal USDC string. */
export function usdc(micro: number | bigint): string {
  return (Number(micro) / 1e6).toFixed(6);
}
