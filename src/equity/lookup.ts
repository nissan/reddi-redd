/**
 * Find a tokenized stock (a CoinGecko RWA) from what a researcher types (issue #57).
 *
 * The home page takes a token or a stock. A stock name or ticker that matches
 * CoinGecko's RWA list offers the wrapper comparison; anything else falls back to the
 * Solana token search. A mint address is never treated as a stock.
 */
import type { CoinGeckoClient } from "../evidence/coingecko.ts";

export interface StockMatch {
  rwaId: string;
  name: string;
  symbol: string;
}

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function rows(body: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
  const b = body as { data?: unknown; rwas?: unknown } | null;
  if (b && Array.isArray(b.data)) return b.data as Array<Record<string, unknown>>;
  if (b && Array.isArray(b.rwas)) return b.rwas as Array<Record<string, unknown>>;
  return [];
}

function toMatch(r: Record<string, unknown>): StockMatch | null {
  const id = typeof r.id === "string" ? r.id : null;
  if (!id) return null;
  return { rwaId: id, name: typeof r.name === "string" ? r.name : id, symbol: typeof r.symbol === "string" ? r.symbol.toUpperCase() : "" };
}

/**
 * Exact id, ticker or name first; then a name that starts with the query (so
 * "nvidia" finds "NVIDIA Corporation"). Ambiguous prefixes return nothing rather
 * than guess. When the list is unavailable, the query is tried as an RWA id.
 */
export async function findStock(client: CoinGeckoClient, query: string): Promise<StockMatch | null> {
  const q = norm(query);
  if (!q || MINT.test(query.trim()) || q.length < 2) return null;
  const list = await client.get("/rwas/list");
  if (list.status === 200) {
    const all = rows(list.body)
      .map((r) => ({ r, m: toMatch(r) }))
      .filter((x): x is { r: Record<string, unknown>; m: StockMatch } => x.m !== null);
    const exact = all.find(({ m }) => norm(m.rwaId) === q || norm(m.symbol) === q || norm(m.name) === q);
    if (exact) return exact.m;
    const prefix = all.filter(({ m }) => norm(m.name).startsWith(q + " ") || norm(m.name).startsWith(q));
    return prefix.length === 1 ? prefix[0]!.m : null;
  }
  const slug = q.replace(/ /g, "-");
  const one = await client.rwa(slug);
  if (one.status !== 200) return null;
  const b = one.body as { id?: string; name?: string; symbol?: string };
  return { rwaId: b.id ?? slug, name: b.name ?? slug, symbol: (b.symbol ?? "").toUpperCase() };
}
