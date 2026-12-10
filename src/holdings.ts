/**
 * Check the tokens a connected wallet holds (issue #61, REDD-030).
 *
 * Reads the wallet's token accounts on Solana mainnet (read-only RPC, nothing signed),
 * keeps the holdings CoinGecko has pools for, and ranks them by a cheap safety baseline
 * from CoinGecko's token info so the riskiest can go to a full brief.
 */
import type { CoinGeckoClient } from "./evidence/coingecko.ts";

export const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];

/** At most this many holdings get a baseline (one CoinGecko call each), largest USD value first. */
export const MAX_BASELINES = 5;

/** The synthetic wallet's owner address (a hash, not a real account), for the recorded balances (issue #113). */
export const SYNTHETIC_OWNER = "SynthWa11etOwner1111111111111111111111111111";

/** A recorded synthetic wallet for the no-network mode: two ACME fixtures and one token with no pools. */
export const SYNTHETIC_WALLET: Holding[] = [
  { mint: "F8ZJwgFP3Nihc39goyHXNfdTtgMauw6bEMjSpn6P94Lp", amount: 1200 },
  { mint: "7Mt9dQr4hN8U2jDy22qiixiBYJNv7LybExtBRVY6wtYz", amount: 250000 },
  { mint: "NoPoo1sSynthetic1111111111111111111111111111", amount: 42 },
];

export interface Holding {
  mint: string;
  /** Balance in whole tokens (uiAmount). */
  amount: number;
}

export interface CheckedHolding {
  mint: string;
  name: string;
  symbol: string;
  amount: number;
  priceUsd: number | null;
  valueUsd: number | null;
  baseline: { mintAuthority: string; freezeAuthority: string; top10Share: number | null; gtScore: number | null } | null;
  risk: number;
  flags: string[];
}

export interface HoldingsCheck {
  /** Holdings with CoinGecko pools, riskiest first. */
  checked: CheckedHolding[];
  /** Priced holdings beyond MAX_BASELINES, listed without a baseline. */
  notChecked: Array<{ mint: string; amount: number; valueUsd: number | null }>;
  /** Non-zero token balances CoinGecko has no Solana pool price for. */
  unsupported: number;
  /** The mint to brief first, or null when nothing is supported. */
  suggestion: string | null;
  message: string;
  /**
   * Issue #113: CoinGecko's wallet balances against the RPC read, per mint. The RPC read stays
   * the source of the holdings; this only says whether CoinGecko sees the same amounts.
   */
  coingeckoBalances?: BalancesCheck;
}

export interface BalancesCheck {
  status: "aligned" | "drift" | "conflict" | "unverified";
  /** Mints both report, and how many of those differ beyond the aligned band. */
  compared: number;
  differing: Array<{ mint: string; rpc: number; coingecko: number; driftPercent: number }>;
  /** Mints the RPC read shows but CoinGecko does not list (often dust or unpriced tokens). */
  notInCoinGecko: number;
  note: string;
}

/** Balance drift bands: amounts should match exactly, so anything over 0.5% is worth a look. */
export const BALANCE_TOLERANCE = { aligned: 0.5, conflict: 5 };

/** Compare the RPC holdings with CoinGecko's wallet balances response. Never throws. */
export function compareBalances(holdings: Holding[], res: { status: number; body: unknown }): BalancesCheck {
  if (res.status !== 200) {
    return { status: "unverified", compared: 0, differing: [], notInCoinGecko: 0,
      note: res.status === 401 || res.status === 403 ? "CoinGecko wallet balances need an Analyst plan or above." : `CoinGecko wallet balances returned HTTP ${res.status}.` };
  }
  const rows = ((res.body as { data?: { attributes?: { balances?: unknown[] } } })?.data?.attributes?.balances ?? []) as Array<Record<string, unknown>>;
  const cg = new Map<string, number>();
  for (const r of rows) {
    if (typeof r.address !== "string") continue;
    const dec = num(r.decimals);
    const amt = num(r.balance) ?? (num(r.balance_raw) !== null && dec !== null ? num(r.balance_raw)! / 10 ** dec : null);
    if (amt !== null) cg.set(r.address, (cg.get(r.address) ?? 0) + amt);
  }
  let compared = 0;
  let notInCoinGecko = 0;
  let worst: BalancesCheck["status"] = "aligned";
  const differing: BalancesCheck["differing"] = [];
  for (const h of holdings) {
    const c = cg.get(h.mint);
    if (c === undefined) { notInCoinGecko++; continue; }
    compared++;
    const drift = h.amount === 0 ? 0 : Math.round(((c - h.amount) / h.amount) * 10000) / 100;
    const a = Math.abs(drift);
    if (a > BALANCE_TOLERANCE.aligned) {
      differing.push({ mint: h.mint, rpc: h.amount, coingecko: c, driftPercent: drift });
      if (a > BALANCE_TOLERANCE.conflict) worst = "conflict";
      else if (worst !== "conflict") worst = "drift";
    }
  }
  if (!compared) return { status: "unverified", compared, differing, notInCoinGecko, note: "CoinGecko listed none of the tokens the RPC read found." };
  const note = worst === "aligned"
    ? `CoinGecko's wallet balances match the RPC read for all ${compared} token(s) both report.`
    : `CoinGecko's balance differs from the RPC read for ${differing.length} of ${compared} token(s); the RPC read is used.`;
  return { status: worst, compared, differing, notInCoinGecko, note };
}

/** Fold getTokenAccountsByOwner (jsonParsed) results into one non-zero balance per mint. */
export function parseTokenAccounts(...results: unknown[]): Holding[] {
  const by = new Map<string, number>();
  for (const r of results) {
    const value = ((r as { value?: unknown[] } | null)?.value ?? []) as Array<{ account?: { data?: { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmount?: number | null; uiAmountString?: string } } } } } }>;
    for (const acc of value) {
      const info = acc.account?.data?.parsed?.info;
      if (!info?.mint) continue;
      const amt = Number(info.tokenAmount?.uiAmountString ?? info.tokenAmount?.uiAmount ?? 0);
      if (!(amt > 0)) continue;
      by.set(info.mint, (by.get(info.mint) ?? 0) + amt);
    }
  }
  return [...by].map(([mint, amount]) => ({ mint, amount }));
}

/** Read a wallet's token balances from a Solana RPC. Read-only: no signature, no transaction. */
export async function readHoldings(rpcUrl: string, owner: string, fetcher: typeof fetch = fetch): Promise<Holding[]> {
  const results = await Promise.all(
    TOKEN_PROGRAMS.map(async (programId, i) => {
      const res = await fetcher(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: i + 1, method: "getTokenAccountsByOwner", params: [owner, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }] }),
      });
      if (!res.ok) throw new Error(`Solana RPC returned HTTP ${res.status}`);
      const body = (await res.json()) as { result?: unknown; error?: { message?: string } };
      if (body.error) throw new Error(`Solana RPC: ${body.error.message ?? "error"}`);
      return body.result;
    }),
  );
  return parseTokenAccounts(...results);
}

const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Score CoinGecko token info. Higher is riskier; each point comes with the reason a person reads. */
export function riskOf(attrs: Record<string, unknown> | null): { risk: number; flags: string[]; baseline: CheckedHolding["baseline"] } {
  if (!attrs) return { risk: 1, flags: ["no token info from CoinGecko; treated as unknown, not as safe"], baseline: null };
  const flags: string[] = [];
  let risk = 0;
  const auth = (v: unknown) => (v === "yes" ? "live" : v === "no" ? "none" : v === null || v === undefined ? "unknown" : String(v).length > 20 ? "live" : String(v));
  const mintAuthority = auth(attrs.mint_authority);
  const freezeAuthority = auth(attrs.freeze_authority);
  if (mintAuthority === "live") (risk += 3), flags.push("mint authority is live: supply can grow");
  if (freezeAuthority === "live") (risk += 3), flags.push("freeze authority is live: balances can be frozen");
  if (mintAuthority === "unknown" || freezeAuthority === "unknown") (risk += 1), flags.push("authorities not reported");
  const holders = attrs.holders as { distribution_percentage?: { top_10?: unknown } } | undefined;
  const top10Share = num(holders?.distribution_percentage?.top_10);
  if (top10Share !== null && top10Share > 50) (risk += 2), flags.push(`top ten addresses hold ${top10Share}%`);
  const gtScore = num(attrs.gt_score);
  if (gtScore !== null && gtScore < 50) (risk += 1), flags.push(`GeckoTerminal score ${gtScore}/100`);
  // Issue #113: CoinGecko's honeypot check, in the same token info response.
  if (attrs.is_honeypot === true || attrs.is_honeypot === "yes") (risk += 3), flags.push("CoinGecko flags it as a honeypot: holders may not be able to sell");
  return { risk, flags, baseline: { mintAuthority, freezeAuthority, top10Share, gtScore } };
}

/**
 * Price the holdings in one CoinGecko call, keep the ones with pools, take a baseline for
 * the largest few, and rank riskiest first (ties: larger position first).
 */
export async function checkHoldings(client: CoinGeckoClient, holdings: Holding[], max = MAX_BASELINES, owner?: string): Promise<HoldingsCheck> {
  const result = await checkHoldingsOnly(client, holdings, max);
  if (!owner || holdings.length === 0) return result;
  // Issue #113: CoinGecko's own view of the wallet, as a check on the RPC read. Never fails the check.
  let balances: BalancesCheck;
  try {
    balances = compareBalances(holdings, await client.walletBalances(owner));
  } catch {
    balances = { status: "unverified", compared: 0, differing: [], notInCoinGecko: 0, note: "CoinGecko wallet balances could not be read." };
  }
  return { ...result, coingeckoBalances: balances };
}

async function checkHoldingsOnly(client: CoinGeckoClient, holdings: Holding[], max: number): Promise<HoldingsCheck> {
  const empty = (message: string, unsupported: number): HoldingsCheck => ({ checked: [], notChecked: [], unsupported, suggestion: null, message });
  if (holdings.length === 0) return empty("This wallet holds no tokens on Solana mainnet, so there is nothing to check.", 0);
  // CoinGecko's multi-token price endpoint takes up to 30 addresses per call; keep the largest balances.
  const sample = [...holdings].sort((a, b) => b.amount - a.amount).slice(0, 30);
  const prices = await client.onchainTokenPrices(sample.map((h) => h.mint));
  if (prices.status !== 200) throw new Error(`CoinGecko token prices returned HTTP ${prices.status}`);
  const tp = ((prices.body as { data?: { attributes?: { token_prices?: Record<string, string | null> } } })?.data?.attributes?.token_prices ?? {}) as Record<string, string | null>;
  const priced = sample
    .map((h) => ({ ...h, priceUsd: num(tp[h.mint]) }))
    .filter((h) => h.priceUsd !== null)
    .map((h) => ({ ...h, valueUsd: h.priceUsd! * h.amount }))
    .sort((a, b) => b.valueUsd - a.valueUsd);
  const unsupported = holdings.length - priced.length;
  if (priced.length === 0) return empty(`None of this wallet's ${holdings.length} token(s) has a Solana pool on CoinGecko, so there is nothing to check.`, unsupported);
  const checked: CheckedHolding[] = [];
  for (const h of priced.slice(0, max)) {
    const info = await client.tokenInfo(h.mint);
    const attrs = info.status === 200 ? (((info.body as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes ?? null) as Record<string, unknown> | null) : null;
    const r = riskOf(attrs);
    checked.push({ mint: h.mint, name: String(attrs?.name ?? "Unknown token"), symbol: String(attrs?.symbol ?? "?"), amount: h.amount, priceUsd: h.priceUsd, valueUsd: h.valueUsd, ...r });
  }
  checked.sort((a, b) => b.risk - a.risk || (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  const top = checked[0]!;
  return {
    checked,
    notChecked: priced.slice(max).map((h) => ({ mint: h.mint, amount: h.amount, valueUsd: h.valueUsd })),
    unsupported,
    suggestion: top.mint,
    message: top.risk > 0 ? `Brief ${top.name} (${top.symbol}) first: ${top.flags.join("; ")}.` : `No baseline flag on any holding; ${top.name} (${top.symbol}) is the largest position.`,
  };
}
