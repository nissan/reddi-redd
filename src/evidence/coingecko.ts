import { canonicalKey, type ApiResponse, type Transport } from "./transport.ts";

export const NETWORK = "solana";
/** LP removals at or above this USD value count as large (issue #113). */
export const LP_REMOVAL_FLOOR_USD = 10_000;

/** Thin CoinGecko v3 client. De-duplicates identical requests within one run (issue #5). */
export class CoinGeckoClient {
  private readonly cache = new Map<string, Promise<ApiResponse & { path: string; query: Record<string, string> }>>();
  readonly requests: string[] = [];
  /** Told about each upstream request (cache misses only), for the run's event stream. */
  onCall?: (path: string, status: number, ms: number) => void;
  constructor(private readonly transport: Transport) {}

  get(path: string, query: Record<string, string> = {}) {
    const key = canonicalKey(path, query);
    let hit = this.cache.get(key);
    if (!hit) {
      this.requests.push(key);
      const started = Date.now();
      hit = this.transport.get(path, query).then((r) => {
        this.onCall?.(path, r.status, Date.now() - started);
        return { ...r, path, query };
      });
      this.cache.set(key, hit);
    }
    return hit;
  }

  searchPools(query: string) {
    return this.get("/onchain/search/pools", { query, network: NETWORK, include: "base_token,quote_token,dex" });
  }
  tokenPools(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/pools`, { include: "base_token,quote_token,dex" });
  }
  tokenInfo(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/info`);
  }
  topHolders(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/top_holders`);
  }
  contract(mint: string) {
    return this.get(`/coins/${NETWORK}/contract/${mint}`);
  }
  markets(coinId: string) {
    return this.get("/coins/markets", { vs_currency: "usd", ids: coinId });
  }
  // ---- More of the Analyst plan per specialist (issue #113, docs/COINGECKO-API.md) ----
  /** Aggregate on-chain token data: price, FDV, market cap, total reserve, 24h volume. */
  tokenData(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}`);
  }
  /** One pool: unique traders, buyers, sellers and locked liquidity, which the token pools list lacks. */
  pool(address: string) {
    return this.get(`/onchain/networks/${NETWORK}/pools/${address}`);
  }
  /** LP removals above a USD floor (Analyst+; PumpSwap and Meteora DAMM v2 pools only, 400 otherwise). */
  liquidityRemovals(pool: string, minUsd = LP_REMOVAL_FLOOR_USD) {
    return this.get(`/onchain/networks/${NETWORK}/pools/${pool}/liquidity_events`, {
      kind: "remove", volume_in_usd_greater_than: String(minUsd), per_page: "50",
    });
  }
  /** Holder count over the last 7 days (Analyst+, beta). */
  holdersChart(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/holders_chart`, { days: "7" });
  }
  /** Circulating vs non-circulating supply and the labelled wallets behind it (Analyst+). */
  supplyBreakdown(coinId: string) {
    return this.get(`/coins/${coinId}/supply_breakdown`);
  }
  /** Daily price for 30 days, for a listed coin. */
  coinChart(coinId: string) {
    return this.get(`/coins/${coinId}/market_chart`, { vs_currency: "usd", days: "30", interval: "daily" });
  }
  /** Daily on-chain candles for 31 days, for a mint CoinGecko does not list (Analyst+). */
  tokenOhlcv(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/ohlcv/day`, { limit: "31", currency: "usd" });
  }
  /** Tickers on centralised and decentralised venues, busiest first (first page, up to 100). */
  tickers(coinId: string) {
    return this.get(`/coins/${coinId}/tickers`, { order: "volume_desc" });
  }
  /** CoinGecko's analyst notes on a coin (Analyst+). */
  insights(coinId: string) {
    return this.get("/insights", { coin_id: coinId, per_page: "5" });
  }
  /** Market-wide data, including the fear and greed index. */
  global() {
    return this.get("/global");
  }
  /** Latest trades across all pools in 24 hours, anomalous ones included so their share can be measured (Analyst+). */
  tokenTrades(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/trades`, { include_anomalous: "true", trading_period: "1d" });
  }
  /** The ten most profitable traders and their balances (Analyst+, beta). */
  topTraders(mint: string) {
    return this.get(`/onchain/networks/${NETWORK}/tokens/${mint}/top_traders`, { traders: "10" });
  }
  /** Tickers of a tokenized RWA, busiest first. */
  rwaTickers(id: string) {
    return this.get(`/rwas/${id}/tickers`, { order: "volume_desc" });
  }
  /** One RWA issuer: market cap and 24h volume across its tokens. */
  rwaIssuer(id: string) {
    return this.get(`/rwas/issuers/${id}`);
  }
  /** A wallet's token balances on Solana (Analyst+; Solana since 1 Dec 2026). */
  walletBalances(owner: string) {
    return this.get(`/onchain/wallets/${owner}/balances`, { networks: NETWORK, per_page: "100" });
  }
  // ---- Tokenized stocks (issues #27, #28) ----
  rwa(id: string) {
    return this.get(`/rwas/${id}`, { tokens: "true", tokenized_market_data: "true" });
  }
  rwaChart(id: string, days = "7") {
    return this.get(`/rwas/${id}/market_chart`, { vs_currency: "usd", days });
  }
  underlyings(rwaId: string) {
    return this.get("/derivatives/underlyings", { rwa_ids: rwaId, underlying_type: "rwa" });
  }
  onchainTokenPrices(mints: string[]) {
    return this.get(`/onchain/simple/networks/${NETWORK}/token_price/${[...mints].sort().join(",")}`, {
      include_total_reserve_in_usd: "true",
    });
  }
}

export type CgResponse = Awaited<ReturnType<CoinGeckoClient["get"]>>;

// ---- JSON:API helpers for the onchain endpoints ----

export interface JsonApiResource {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: { id: string; type: string } | null }>;
}

export function resources(body: unknown): JsonApiResource[] {
  const data = (body as { data?: unknown })?.data;
  return Array.isArray(data) ? (data as JsonApiResource[]) : data ? [data as JsonApiResource] : [];
}

export function included(body: unknown): JsonApiResource[] {
  const inc = (body as { included?: unknown })?.included;
  return Array.isArray(inc) ? (inc as JsonApiResource[]) : [];
}

/** "solana_<address>" -> "<address>" */
export function addressFromId(id: string | undefined): string | undefined {
  if (!id) return undefined;
  const i = id.indexOf("_");
  return i >= 0 ? id.slice(i + 1) : id;
}

export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function looksLikeMint(s: string): boolean {
  return BASE58.test(s.trim());
}
