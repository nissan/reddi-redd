import { addressFromId, included, looksLikeMint, num, resources, type CoinGeckoClient } from "./evidence/coingecko.ts";
import type { Candidate, ConfirmedAsset, PoolRef } from "./evidence/types.ts";

/** Ubiquitous quote assets; a search hit on these is not the project the user named. */
const COMMON_QUOTES = new Set([
  "So11111111111111111111111111111111111111112", // wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

export type Resolution =
  | { kind: "candidates"; query: string; candidates: Candidate[] }
  | { kind: "needs_mint"; query: string; reason: string };

interface TokenMeta {
  name: string;
  symbol: string;
  /** CoinGecko coin id when the token is a listed coin. */
  coinId?: string;
}

function tokenIndex(body: unknown): Map<string, TokenMeta> {
  const m = new Map<string, TokenMeta>();
  for (const r of included(body)) {
    if (r.type !== "token") continue;
    const a = r.attributes ?? {};
    const addr = String(a.address ?? addressFromId(r.id));
    const coinId = typeof a.coingecko_coin_id === "string" && a.coingecko_coin_id ? a.coingecko_coin_id : undefined;
    m.set(addr, { name: String(a.name ?? ""), symbol: String(a.symbol ?? ""), ...(coinId ? { coinId } : {}) });
  }
  return m;
}

function dexName(r: { relationships?: Record<string, { data?: { id: string } | null }> }): string {
  return r.relationships?.dex?.data?.id ?? "unknown";
}

/** Pools from a JSON:API pools response, grouped by the token mint on each side. */
function poolsByMint(body: unknown): Map<string, { meta: TokenMeta; pools: PoolRef[] }> {
  const tokens = tokenIndex(body);
  const out = new Map<string, { meta: TokenMeta; pools: PoolRef[] }>();
  const seen = new Set<string>();
  for (const p of resources(body)) {
    if (p.type !== "pool") continue;
    const a = p.attributes ?? {};
    const address = String(a.address ?? addressFromId(p.id));
    for (const side of ["base", "quote"] as const) {
      const mint = addressFromId(p.relationships?.[`${side}_token`]?.data?.id ?? undefined);
      if (!mint) continue;
      const key = `${mint}:${address}`;
      if (seen.has(key)) continue; // de-duplicate repeated pool addresses
      seen.add(key);
      const entry = out.get(mint) ?? { meta: tokens.get(mint) ?? { name: "", symbol: "" }, pools: [] };
      const vol = (a.volume_usd as { h24?: unknown } | undefined)?.h24;
      entry.pools.push({ address, name: String(a.name ?? ""), dex: dexName(p), reserveUsd: num(a.reserve_in_usd), volume24hUsd: num(vol), side });
      out.set(mint, entry);
    }
  }
  for (const e of out.values()) e.pools.sort(poolOrder);
  return out;
}

/** Pools that traded in the last 24h first, then by reserve. An idle pool is a poor sample. */
export function poolOrder(x: PoolRef, y: PoolRef): number {
  const active = (p: PoolRef) => ((p.volume24hUsd ?? 0) > 0 ? 1 : 0);
  return active(y) - active(x) || (y.reserveUsd ?? -1) - (x.reserveUsd ?? -1);
}

const totalReserve = (c: Candidate) => c.pools.reduce((s, p) => s + (p.reserveUsd ?? 0), 0);

/**
 * Order candidates so the likely intended token is first, but never auto-select:
 * exact symbol match, then a listed CoinGecko coin, then more pools, then more reserve.
 * A copycat with the same name and one pool must not outrank the listed token.
 */
export function rankCandidates(query: string, candidates: Candidate[]): Candidate[] {
  const q = query.trim().toLowerCase();
  const key = (c: Candidate) => [
    c.symbol.toLowerCase() === q ? 1 : 0,
    c.coinId ? 1 : 0,
    c.pools.length,
    totalReserve(c),
  ];
  return [...candidates].sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i]! - ka[i]!;
    return 0;
  });
}

/**
 * UC-004: turn what the researcher typed into candidates they must confirm.
 * A typed mint bypasses name search. Nothing is hired until confirm() succeeds.
 */
export async function resolve(client: CoinGeckoClient, input: string): Promise<Resolution> {
  const query = input.trim();
  if (!query) return { kind: "needs_mint", query, reason: "empty query" };
  if (looksLikeMint(query)) {
    const res = await client.tokenPools(query);
    const entry = res.status === 200 ? poolsByMint(res.body).get(query) : undefined;
    if (!entry) return { kind: "needs_mint", query, reason: `no Solana pools found for mint ${query}` };
    return { kind: "candidates", query, candidates: [{ mint: query, ...entry.meta, pools: entry.pools }] };
  }
  const res = await client.searchPools(query);
  if (res.status !== 200) return { kind: "needs_mint", query, reason: `pool search returned HTTP ${res.status}` };
  const q = query.toLowerCase();
  const candidates: Candidate[] = [];
  for (const [mint, { meta, pools }] of poolsByMint(res.body)) {
    // Quote assets sit in almost every pool, so they only count when the user typed their exact symbol ("USDC").
    if (COMMON_QUOTES.has(mint) && meta.symbol.toLowerCase() !== q) continue;
    const matches = meta.symbol.toLowerCase().includes(q) || meta.name.toLowerCase().includes(q);
    if (!matches) continue;
    candidates.push({ mint, ...meta, pools });
  }
  if (!candidates.length) return { kind: "needs_mint", query, reason: `no Solana token matching "${query}"; paste the mint address` };
  return { kind: "candidates", query, candidates: rankCandidates(query, candidates) };
}

/**
 * Anchor the chosen mint against its own pools endpoint: the mint must be the base
 * or quote token of at least one returned pool.
 */
export async function confirm(
  client: CoinGeckoClient,
  candidate: Candidate,
  confirmedBy: ConfirmedAsset["confirmedBy"],
  now: () => Date = () => new Date(),
): Promise<ConfirmedAsset> {
  const res = await client.tokenPools(candidate.mint);
  const entry = res.status === 200 ? poolsByMint(res.body).get(candidate.mint) : undefined;
  if (!entry || entry.pools.length === 0) {
    throw new Error(`mint ${candidate.mint} is not a base or quote token of any returned Solana pool`);
  }
  return {
    mint: candidate.mint,
    name: entry.meta.name || candidate.name,
    symbol: entry.meta.symbol || candidate.symbol,
    ...((entry.meta.coinId ?? candidate.coinId) ? { coinId: entry.meta.coinId ?? candidate.coinId } : {}),
    pools: entry.pools,
    confirmedAt: now().toISOString(),
    confirmedBy,
  };
}
