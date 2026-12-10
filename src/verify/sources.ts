/**
 * Free sources that are independent of CoinGecko (issue #99). The Researcher uses
 * them to recompute the figures each specialist's CoinGecko pack reports, so a brief
 * can say which figures were confirmed and which drift. CoinGecko stays the primary
 * source; these never replace a figure, only check it.
 *
 * - Jupiter Price API v3 and Tokens API v2 (api.jup.ag, keyless at a low rate; JUPITER_API_KEY optional)
 * - DexScreener pools of a token (api.dexscreener.com/token-pairs/v1, keyless; up to 30 pools.
 *   tokens/v1 returned only one JUP pool on 10 Dec, so it is not used)
 * - Pyth Hermes price feeds, only when PYTH_API_KEY or PYTH_HERMES_URL is set (Hermes has
 *   refused keyless prices since 26 Aug 2026; the owner has no paid Pyth plan, 10 Dec)
 * - Solana mainnet JSON-RPC (getTokenSupply, getTokenLargestAccounts)
 *
 * A source that fails, times out or has no record gives a response with a non-200
 * status. The cross-checker then marks the figure unverified; it never guesses.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { redactUrl } from "../equity/mint.ts";

export type SourceName = "jupiter" | "jupiter-tokens" | "dexscreener" | "pyth" | "solana-rpc";

export interface SourceResponse {
  source: SourceName;
  /** Path without host credentials, e.g. /price/v3 or getTokenSupply. */
  endpoint: string;
  query: Record<string, string>;
  status: number;
  body: unknown;
  retrievedAt: string;
  digest: string;
  synthetic: boolean;
  /** Why the call gave no usable body (timeout, HTTP error, not recorded). */
  error?: string;
}

export interface IndependentSources {
  jupiterPrice(mint: string): Promise<SourceResponse>;
  /** Jupiter's token record: circulating supply, holder count, audit flags. */
  jupiterToken(mint: string): Promise<SourceResponse>;
  dexPairs(mint: string): Promise<SourceResponse>;
  tokenSupply(mint: string): Promise<SourceResponse>;
  largestAccounts(mint: string): Promise<SourceResponse>;
  /** Pyth feeds whose symbol matches, for a listed coin only (symbols are not unique on Solana). */
  pythFeeds(symbol: string): Promise<SourceResponse>;
  pythLatest(feedId: string): Promise<SourceResponse>;
  /**
   * Any read-only Solana mainnet JSON-RPC call, for the control-key trace (#111). A JSON-RPC
   * error answers with status 502. Optional so older recorded sources stay valid.
   */
  chain?(method: string, params: unknown[]): Promise<SourceResponse>;
}

/** The fixture key for a chain call: "rpc:<method>:<params as JSON>". */
export const chainKey = (method: string, params: unknown[]) => `rpc:${method}:${JSON.stringify(params)}`;

/** Where a chain call is recorded in a source: the first account or signature it names. */
function chainQuery(params: unknown[], rpc: string): Record<string, string> {
  const first = params[0];
  const subject = typeof first === "string" ? first : Array.isArray(first) ? first.join(",") : "";
  return { ...(subject ? { account: subject } : {}), rpc };
}

export const SOURCE_LABEL: Record<SourceName, string> = {
  jupiter: "Jupiter Price API v3",
  "jupiter-tokens": "Jupiter Tokens API v2",
  dexscreener: "DexScreener",
  pyth: "Pyth Hermes",
  "solana-rpc": "Solana RPC",
};

const digestOf = (body: unknown) => createHash("sha256").update(JSON.stringify(body ?? null)).digest("hex");

type Fetch = typeof fetch;

export interface HttpSourcesOptions {
  rpcUrl: string;
  fetchImpl?: Fetch;
  /** Per-call limit; a slow source must not hold a paid run open. */
  timeoutMs?: number;
  /** Limit for getTokenLargestAccounts, which is much slower than the rest (default 20 s). */
  largestAccountsTimeoutMs?: number;
  jupiterApiKey?: string;
  /** Hermes base URL. Default: pyth.dourolabs.app/hermes with a key, else public hermes.pyth.network. */
  pythUrl?: string;
  /** Pyth API key, sent as `Authorization: Bearer` (Hermes needs one for prices since 26 Aug 2026). */
  pythApiKey?: string;
}

/** getTokenLargestAccounts limit; runs in parallel with the other checks, inside the run's lifetime. */
export const LARGEST_ACCOUNTS_TIMEOUT_MS = 20_000;

export const PYTH_KEYED_HERMES = "https://pyth.dourolabs.app/hermes";
export const PYTH_PUBLIC_HERMES = "https://hermes.pyth.network";

/** Live sources. Each distinct request is made once per run. */
export class HttpSources implements IndependentSources {
  private readonly cache = new Map<string, Promise<SourceResponse>>();
  private readonly fetchImpl: Fetch;
  private readonly timeoutMs: number;
  constructor(private readonly opts: HttpSourcesOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 6000;
  }

  private once(key: string, make: () => Promise<SourceResponse>): Promise<SourceResponse> {
    let hit = this.cache.get(key);
    if (!hit) {
      hit = make();
      this.cache.set(key, hit);
    }
    return hit;
  }

  private async http(source: SourceName, url: URL, endpoint: string, query: Record<string, string>, init: RequestInit = {}, timeoutMs = this.timeoutMs): Promise<SourceResponse> {
    const retrievedAt = new Date().toISOString();
    // Our own timer (not AbortSignal.timeout, whose timer does not hold the process open) bounds
    // the whole call, body included, even if a fetch implementation ignores the abort signal.
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctl.abort();
        reject(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
      }, timeoutMs);
    });
    try {
      const { res, text } = await Promise.race([
        this.fetchImpl(url, { ...init, signal: ctl.signal }).then(async (r) => ({ res: r, text: await r.text() })),
        expired,
      ]);
      let body: unknown = null;
      try {
        body = text ? (JSON.parse(text) as unknown) : null;
      } catch {
        return { source, endpoint, query, status: res.status, body: null, retrievedAt, digest: digestOf(null), synthetic: false, error: "response was not JSON" };
      }
      return { source, endpoint, query, status: res.status, body, retrievedAt, digest: digestOf(body), synthetic: false, ...(res.ok ? {} : { error: `HTTP ${res.status}` }) };
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      const error = name === "TimeoutError" || name === "AbortError" ? `no answer within ${timeoutMs} ms` : "request failed";
      return { source, endpoint, query, status: 0, body: null, retrievedAt, digest: digestOf(null), synthetic: false, error };
    } finally {
      clearTimeout(timer);
    }
  }

  jupiterPrice(mint: string) {
    return this.once(`jupiter:${mint}`, () => {
      const url = new URL("https://api.jup.ag/price/v3");
      url.searchParams.set("ids", mint);
      const headers: Record<string, string> = this.opts.jupiterApiKey ? { "x-api-key": this.opts.jupiterApiKey } : {};
      return this.http("jupiter", url, "/price/v3", { ids: mint }, { headers });
    });
  }

  jupiterToken(mint: string) {
    return this.once(`jupiter-tokens:${mint}`, () => {
      const url = new URL("https://api.jup.ag/tokens/v2/search");
      url.searchParams.set("query", mint);
      const headers: Record<string, string> = this.opts.jupiterApiKey ? { "x-api-key": this.opts.jupiterApiKey } : {};
      return this.http("jupiter-tokens", url, "/tokens/v2/search", { query: mint }, { headers });
    });
  }

  dexPairs(mint: string) {
    return this.once(`dexscreener:${mint}`, () =>
      this.http("dexscreener", new URL(`https://api.dexscreener.com/token-pairs/v1/solana/${mint}`), `/token-pairs/v1/solana/${mint}`, {}));
  }

  /** Joins a Hermes path onto the base, keeping any base path (e.g. /hermes). */
  private pythEndpoint(path: string): URL {
    const base = this.opts.pythUrl ?? (this.opts.pythApiKey ? PYTH_KEYED_HERMES : PYTH_PUBLIC_HERMES);
    return new URL(base.replace(/\/+$/, "") + path);
  }

  private pythInit(): RequestInit {
    return this.opts.pythApiKey ? { headers: { authorization: `Bearer ${this.opts.pythApiKey}` } } : {};
  }

  /** Pyth is used only when configured: without a key Hermes refuses prices, so don't call it. */
  private get pythOn(): boolean {
    return !!(this.opts.pythApiKey || this.opts.pythUrl);
  }

  private pythOff(endpoint: string, query: Record<string, string>): Promise<SourceResponse> {
    return Promise.resolve({ source: "pyth", endpoint, query, status: 0, body: null, retrievedAt: new Date().toISOString(), digest: digestOf(null), synthetic: false, error: "not configured" });
  }

  pythFeeds(symbol: string) {
    if (!this.pythOn) return this.pythOff("/v2/price_feeds", { query: symbol, asset_type: "crypto" });
    return this.once(`pyth:search:${symbol}`, () => {
      const url = this.pythEndpoint("/v2/price_feeds");
      url.searchParams.set("query", symbol);
      url.searchParams.set("asset_type", "crypto");
      return this.http("pyth", url, "/v2/price_feeds", { query: symbol, asset_type: "crypto" }, this.pythInit());
    });
  }

  pythLatest(feedId: string) {
    if (!this.pythOn) return this.pythOff("/v2/updates/price/latest", { "ids[]": feedId, parsed: "true" });
    return this.once(`pyth:latest:${feedId}`, () => {
      const url = this.pythEndpoint("/v2/updates/price/latest");
      url.searchParams.append("ids[]", feedId);
      url.searchParams.set("parsed", "true");
      url.searchParams.set("encoding", "hex");
      return this.http("pyth", url, "/v2/updates/price/latest", { "ids[]": feedId, parsed: "true" }, this.pythInit());
    });
  }

  private rpc(method: string, mint: string, timeoutMs = this.timeoutMs) {
    return this.once(`rpc:${method}:${mint}`, () =>
      this.http("solana-rpc", new URL(this.opts.rpcUrl), method, { account: mint, rpc: redactUrl(this.opts.rpcUrl) }, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [mint, { commitment: "confirmed" }] }),
      }, timeoutMs).then((r) => (r.status === 200 && (r.body as { error?: unknown })?.error ? { ...r, status: 502, error: "RPC returned an error" } : r)));
  }

  chain(method: string, params: unknown[]) {
    return this.once(chainKey(method, params), () =>
      this.http("solana-rpc", new URL(this.opts.rpcUrl), method, chainQuery(params, redactUrl(this.opts.rpcUrl)), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }).then((r) => (r.status === 200 && (r.body as { error?: unknown })?.error ? { ...r, status: 502, error: "RPC returned an error" } : r)));
  }

  tokenSupply(mint: string) {
    return this.rpc("getTokenSupply", mint);
  }
  /** Scans every token account of the mint: slow for widely held tokens (over 6 s for JUP on 10 Dec), so it gets more time. */
  largestAccounts(mint: string) {
    return this.rpc("getTokenLargestAccounts", mint, this.opts.largestAccountsTimeoutMs ?? Math.max(this.timeoutMs, LARGEST_ACCOUNTS_TIMEOUT_MS));
  }
}

interface FixtureIndex {
  synthetic: boolean;
  retrievedAt: string;
  responses: Record<string, { file?: string; status?: number }>;
}

/**
 * Replays recorded independent responses from a directory with an index.json that maps
 * keys ("jupiter:<mint>", "jupiter-tokens:<mint>", "dexscreener:<mint>", "rpc:getTokenSupply:<mint>",
 * "rpc:getTokenLargestAccounts:<mint>", "pyth:search:<SYMBOL>", "pyth:latest:<id>")
 * to files or bare statuses. A key that is not recorded answers as unreachable.
 */
export class FixtureSources implements IndependentSources {
  private readonly index: FixtureIndex;
  constructor(private readonly dir: string) {
    const file = join(dir, "index.json");
    this.index = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as FixtureIndex) : { synthetic: true, retrievedAt: new Date(0).toISOString(), responses: {} };
  }

  private async replay(key: string, source: SourceName, endpoint: string, query: Record<string, string>): Promise<SourceResponse> {
    const entry = this.index.responses[key];
    const base = { source, endpoint, query, retrievedAt: this.index.retrievedAt, synthetic: this.index.synthetic };
    if (!entry) return { ...base, status: 0, body: null, digest: digestOf(null), error: "not recorded" };
    const body = entry.file ? (JSON.parse(readFileSync(join(this.dir, entry.file), "utf8")) as unknown) : null;
    const status = entry.status ?? 200;
    return { ...base, status, body, digest: digestOf(body), ...(status === 200 ? {} : { error: `HTTP ${status}` }) };
  }

  jupiterPrice(mint: string) {
    return this.replay(`jupiter:${mint}`, "jupiter", "/price/v3", { ids: mint });
  }
  jupiterToken(mint: string) {
    return this.replay(`jupiter-tokens:${mint}`, "jupiter-tokens", "/tokens/v2/search", { query: mint });
  }
  dexPairs(mint: string) {
    return this.replay(`dexscreener:${mint}`, "dexscreener", `/token-pairs/v1/solana/${mint}`, {});
  }
  tokenSupply(mint: string) {
    return this.replay(`rpc:getTokenSupply:${mint}`, "solana-rpc", "getTokenSupply", { account: mint, rpc: "fixture" });
  }
  largestAccounts(mint: string) {
    return this.replay(`rpc:getTokenLargestAccounts:${mint}`, "solana-rpc", "getTokenLargestAccounts", { account: mint, rpc: "fixture" });
  }
  pythFeeds(symbol: string) {
    return this.replay(`pyth:search:${symbol}`, "pyth", "/v2/price_feeds", { query: symbol, asset_type: "crypto" });
  }
  pythLatest(feedId: string) {
    return this.replay(`pyth:latest:${feedId}`, "pyth", "/v2/updates/price/latest", { "ids[]": feedId, parsed: "true" });
  }
  chain(method: string, params: unknown[]) {
    return this.replay(chainKey(method, params), "solana-rpc", method, chainQuery(params, "fixture"));
  }
}
