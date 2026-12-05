/**
 * Evidence contract (issue #5). Every figure a brief reports must resolve to one
 * Observation, which records where the value came from and when.
 */

/** How a field was present in the upstream response. */
export type Coverage =
  | "present" // field present with a value
  | "null" // field present but explicitly null (for authorities: no authority)
  | "missing" // field or record absent from the response
  | "not_listed" // the asset has no CoinGecko coin listing (404 on contract lookup)
  | "unavailable_plan" // endpoint denied for the configured API plan
  | "denied"; // upstream refused or rate-limited after the bounded retry

export interface Source {
  /** API path without base URL or credentials, e.g. /onchain/networks/solana/tokens/{mint}/info */
  endpoint: string;
  query: Record<string, string>;
  /** JSON pointer to the field within the response body. */
  pointer: string;
  /** When this run retrieved the response (ISO 8601). */
  retrievedAt: string;
  /** SHA-256 of the canonical response body. */
  snapshotDigest: string;
  /** True for recorded synthetic fixtures. Synthetic data is never live evidence. */
  synthetic: boolean;
  /** Set when the response was bought per call over x402 (issue #29). */
  payment?: DataPayment;
}

/** A per-call data purchase: who was paid, how much, and the settling transaction. */
export interface DataPayment {
  scheme: "x402";
  network: string;
  asset: string;
  /** Amount in the asset's base units (micro-USDC for USDC). */
  amount: string;
  payTo: string;
  /** Settlement transaction signature, when the facilitator reported one. */
  transaction?: string;
}

export type ObservationValue = number | string | boolean | null;

export interface Observation {
  id: string;
  chain: "solana";
  mint: string;
  poolAddress?: string;
  coinId?: string;
  /** CoinGecko RWA id for tokenized stock observations (issue #27). */
  rwaId?: string;
  metric: string;
  unit: string;
  value: ObservationValue;
  coverage: Coverage;
  /** Upstream observation time when the source provides one. */
  observedAt?: string;
  source: Source;
  derivation?: { formula: string; inputs: string[]; rounding: string };
  /** A caveat a reader must see alongside the value. */
  note?: string;
}

export type Role = "market" | "liquidity" | "safety";

export interface EvidencePack {
  role: Role;
  mint: string;
  observations: Observation[];
}

export interface PoolRef {
  address: string;
  name: string;
  dex: string;
  /** Pool reserve in USD. Counts both sides of the pool, not only this token. */
  reserveUsd: number | null;
  volume24hUsd?: number | null;
  /** Whether the asset is the pool's base or quote token. */
  side: "base" | "quote";
}

export interface Candidate {
  mint: string;
  name: string;
  symbol: string;
  coinId?: string;
  pools: PoolRef[];
}

export interface ConfirmedAsset extends Candidate {
  confirmedAt: string;
  /** How the user confirmed the mapping. */
  confirmedBy: "selection" | "mint";
}
