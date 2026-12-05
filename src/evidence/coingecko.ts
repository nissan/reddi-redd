import { canonicalKey, type ApiResponse, type Transport } from "./transport.ts";

export const NETWORK = "solana";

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
