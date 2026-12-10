/**
 * Independent cross-check of the CoinGecko figures in each specialist's pack (issue #99).
 *
 * For each figure with a free independent source, the Researcher records the independent
 * value as its own observation (cited like any other) and the drift between the two as a
 * derived observation, then grades the pair against a per-metric tolerance:
 *
 *   aligned    |drift| within the aligned tolerance
 *   drift      between the two tolerances
 *   conflict   beyond the conflict tolerance
 *   unverified no independent value (no free method, or the source failed): never guessed
 *
 * CoinGecko stays the primary figure. New observations are appended after the pack's
 * own, so existing evidence IDs keep their meaning. The claim checker is untouched; the
 * Researcher only lowers the confidence of passed findings that cite drifting figures.
 */
import type { CheckedFinding, FindingConfidence } from "../claims.ts";
import { citedIds } from "../claims.ts";
import type { ConfirmedAsset, EvidencePack, Observation, Source } from "../evidence/types.ts";
import { SOURCE_LABEL, type IndependentSources, type SourceName, type SourceResponse } from "./sources.ts";

export type Agreement = "aligned" | "drift" | "conflict" | "unverified";

export interface Tolerance {
  /** |drift| at or below this is aligned. */
  aligned: number;
  /** |drift| above this is a conflict; between the two is drift. */
  conflict: number;
}

export interface CrossCheck {
  /** The CoinGecko metric being checked, e.g. "price". */
  metric: string;
  /** The CoinGecko observation (primary figure). */
  observationId: string;
  poolAddress?: string;
  coingecko: number | string | null;
  /** The independently computed value, when one was obtained. */
  independent: number | string | null;
  independentId?: string;
  /** The derived drift observation, for numeric checks. */
  driftId?: string;
  /** Human label of the independent source, e.g. "Jupiter Price API v3". */
  source: string;
  /** Signed drift: percent of the CoinGecko value, or percentage points for shares. */
  drift?: number;
  driftUnit?: "percent" | "percentage points";
  tolerance?: Tolerance;
  status: Agreement;
  /** Why the status is what it is, in plain words. */
  note: string;
  /**
   * "ours" (issue #113): the checked figure is one the Researcher computed or picked itself, and
   * CoinGecko's own aggregate is the check. Then `independent` holds our figure and `coingecko`
   * CoinGecko's, and the drift is ours relative to CoinGecko's.
   */
  subject?: "ours";
}

export interface CrossCheckResult {
  pack: EvidencePack;
  checks: CrossCheck[];
}

/** Per-metric tolerances. Windows and methods differ between sources, so these are deliberately loose. */
export const TOLERANCE: Record<string, Tolerance> = {
  price: { aligned: 1, conflict: 5 },
  pool_price: { aligned: 1, conflict: 5 },
  price_change_24h: { aligned: 1.5, conflict: 5 },
  pool_price_change_24h: { aligned: 1.5, conflict: 5 },
  total_supply: { aligned: 0.5, conflict: 5 },
  fully_diluted_valuation: { aligned: 2, conflict: 10 },
  market_cap: { aligned: 5, conflict: 25 },
  // Providers draw the locked/unlocked line differently, so supply and holder counts get wide bands.
  circulating_supply: { aligned: 5, conflict: 25 },
  holder_count: { aligned: 10, conflict: 50 },
  volume_24h: { aligned: 10, conflict: 50 },
  pool_reserve: { aligned: 5, conflict: 20 },
  pool_volume_24h: { aligned: 10, conflict: 30 },
  pool_buys_24h: { aligned: 10, conflict: 30 },
  pool_sells_24h: { aligned: 10, conflict: 30 },
  top10_holder_share: { aligned: 3, conflict: 10 },
  largest_holder_share: { aligned: 2, conflict: 10 },
};

/**
 * Our own figures checked against CoinGecko's aggregate for the same thing (issue #113).
 * Our reserve sum counts only the returned pools and both sides of each, so it is checked loosely.
 */
export const OWN_TOLERANCE: Record<string, Tolerance & { against: string; kind: "relative" | "points"; label: string; why: string }> = {
  pool_price: { aligned: 1, conflict: 5, against: "onchain_price", kind: "relative", label: "CoinGecko token data",
    why: "The deepest pool's price against GeckoTerminal's price for the token across all its pools." },
  // Not compared: our summed reserve (both sides of the returned pools) against GeckoTerminal's total_reserve_in_usd.
  // The 21-token production re-run (10 Dec, report v6) put them between -63% and +17,214% apart, both ways, so the two
  // measure different things and a gap says nothing about our sum. onchain_total_reserve stays as its own observation.
  circulating_share: { aligned: 2, conflict: 10, against: "breakdown_circulating_share", kind: "points", label: "CoinGecko supply breakdown",
    why: "Our circulating ÷ total against the share the supply breakdown states." },
};

/** Figures with no free independent method: listed as unverified with the reason. */
const NO_METHOD: Record<string, string> = {
  max_supply: "A supply cap is a project statement, not an on-chain value for most SPL tokens.",
  gt_score: "GeckoTerminal's own score; it has no independent equivalent.",
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function grade(drift: number, tol: Tolerance): Exclude<Agreement, "unverified"> {
  const a = Math.abs(drift);
  if (a <= tol.aligned) return "aligned";
  if (a <= tol.conflict) return "drift";
  return "conflict";
}

class Checker {
  readonly added: Observation[] = [];
  readonly checks: CrossCheck[] = [];
  private next: number;
  private readonly prefix: string;
  constructor(private readonly pack: EvidencePack) {
    this.next = pack.observations.length + 1;
    this.prefix = pack.role[0]!.toUpperCase();
  }

  obs(metric: string, poolAddress?: string): Observation | undefined {
    return this.pack.observations.find((o) => o.metric === metric && (poolAddress === undefined || o.poolAddress === poolAddress));
  }

  private id(): string {
    return `${this.prefix}${this.next++}`;
  }

  private push(o: Omit<Observation, "id" | "chain" | "mint">): Observation {
    const full: Observation = { id: this.id(), chain: "solana", mint: this.pack.mint, ...o };
    this.added.push(full);
    return full;
  }

  /** An observation for an independent value read from one response. */
  independent(cg: Observation, res: SourceResponse, pointer: string, value: number, note: string): Observation {
    return this.push({
      metric: `${cg.metric}_${res.source.replace(/-/g, "_")}`,
      unit: cg.unit,
      value,
      coverage: "present",
      source: sourceOf(res, pointer),
      ...(cg.poolAddress ? { poolAddress: cg.poolAddress } : {}),
      note: `Independent check of ${cg.id} (${cg.metric}) from ${SOURCE_LABEL[res.source]}. ${note}`,
    });
  }

  /** An independent value computed from other independent observations (e.g. price × supply). */
  computed(cg: Observation, metric: string, value: number, formula: string, inputs: Observation[], note: string): Observation {
    return this.push({
      metric,
      unit: cg.unit,
      value,
      coverage: "present",
      source: { ...inputs[0]!.source, pointer: "(derived)" },
      derivation: { formula, inputs: inputs.map((o) => o.id), rounding: "none" },
      note: `Independent check of ${cg.id} (${cg.metric}). ${note}`,
    });
  }

  /** Record that a figure could not be checked, and why. */
  unverified(cg: Observation, source: string, note: string): void {
    this.checks.push({
      metric: cg.metric,
      observationId: cg.id,
      ...(cg.poolAddress ? { poolAddress: cg.poolAddress } : {}),
      coingecko: typeof cg.value === "boolean" ? String(cg.value) : cg.value,
      independent: null,
      source,
      status: "unverified",
      note,
    });
  }

  /**
   * Compare a CoinGecko figure with an independent one and record the drift as a derived
   * observation. "relative" is percent of the CoinGecko value; "points" is a plain difference
   * (for percentages); "lower_bound" is relative, but the independent value is expected to be
   * lower (on-chain volume excludes off-chain venues), so only an excess counts against it.
   */
  compare(cg: Observation, ind: Observation, source: string, kind: "relative" | "points" | "lower_bound", extra = ""): void {
    const tol = TOLERANCE[cg.metric]!;
    const a = cg.value as number;
    const b = ind.value as number;
    let drift: number;
    let formula: string;
    let unit: "percent" | "percentage points";
    if (kind === "points") {
      drift = round2(b - a);
      formula = `${ind.id} − ${cg.id}`;
      unit = "percentage points";
    } else {
      if (a === 0) {
        if (b === 0) drift = 0;
        else {
          this.unverified(cg, source, `CoinGecko reports zero, so a percentage drift is undefined; ${source} reports ${b}.`);
          return;
        }
      } else drift = round2(((b - a) / Math.abs(a)) * 100);
      formula = `(${ind.id} − ${cg.id}) / ${cg.id} × 100`;
      unit = "percent";
    }
    let status: Exclude<Agreement, "unverified">;
    let note: string;
    if (kind === "lower_bound") {
      // Only on-chain volume is visible to the independent source: lower is expected.
      status = drift <= tol.aligned ? "aligned" : drift <= tol.conflict ? "drift" : "conflict";
      note = drift <= tol.aligned
        ? `${source} sees ${b <= a ? "at most" : "about"} CoinGecko's figure, as expected: it counts on-chain pairs only, CoinGecko also counts off-chain venues.`
        : `${source} sees more on-chain than CoinGecko reports in total.`;
      // A small on-chain share is normal for a coin traded on exchanges (JUP live, 10 Dec: about 3%),
      // so it is reported, not counted against the figure.
      if (status === "aligned" && a > 0 && b / a < 0.05) {
        note = `On-chain pairs show under 5% of CoinGecko's figure: most reported volume is on exchanges the chain cannot confirm.`;
      }
    } else {
      status = grade(drift, tol);
      const u = unit === "percent" ? "%" : " points";
      note = status === "aligned"
        ? `Within ${tol.aligned}${u} of ${source}.`
        : `${source} differs by ${drift > 0 ? "+" : ""}${drift}${u} (${status === "conflict" ? `beyond ${tol.conflict}` : `over ${tol.aligned}`}${u}).`;
    }
    const d = this.push({
      metric: `${cg.metric}_drift_vs_${ind.metric.slice(cg.metric.length + 1) || "independent"}`,
      unit,
      value: drift,
      coverage: "present",
      source: { ...ind.source, pointer: "(derived)" },
      derivation: { formula, inputs: [ind.id, cg.id], rounding: "2 decimal places" },
      ...(cg.poolAddress ? { poolAddress: cg.poolAddress } : {}),
      note: `Drift of ${cg.id} (CoinGecko) from ${ind.id} (${source}). ${status}.`,
    });
    this.checks.push({
      metric: cg.metric,
      observationId: cg.id,
      ...(cg.poolAddress ? { poolAddress: cg.poolAddress } : {}),
      coingecko: a,
      independent: b,
      independentId: ind.id,
      driftId: d.id,
      source,
      drift,
      driftUnit: unit,
      tolerance: tol,
      status,
      note: extra ? `${note} ${extra}` : note,
    });
  }

  /** Check a figure we computed against CoinGecko's own aggregate (issue #113). */
  ours(own: Observation, ref: Observation): void {
    const t = OWN_TOLERANCE[own.metric]!;
    const a = ref.value as number;
    const b = own.value as number;
    const base = { metric: own.metric, observationId: own.id, ...(own.poolAddress ? { poolAddress: own.poolAddress } : {}),
      coingecko: a, independent: b, independentId: ref.id, source: t.label, subject: "ours" as const };
    let drift: number;
    let formula: string;
    if (t.kind === "points") {
      drift = round2(b - a);
      formula = `${own.id} − ${ref.id}`;
    } else {
      if (a === 0) {
        this.checks.push({ ...base, status: "unverified", note: `CoinGecko reports zero, so a percentage drift is undefined.` });
        return;
      }
      drift = round2(((b - a) / Math.abs(a)) * 100);
      formula = `(${own.id} − ${ref.id}) / ${ref.id} × 100`;
    }
    const unit = t.kind === "points" ? "percentage points" : "percent";
    const status = grade(drift, t);
    const u = t.kind === "points" ? " points" : "%";
    const d = this.push({
      metric: `${own.metric}_drift_vs_coingecko`,
      unit,
      value: drift,
      coverage: "present",
      source: { ...ref.source, pointer: "(derived)" },
      derivation: { formula, inputs: [own.id, ref.id], rounding: "2 decimal places" },
      ...(own.poolAddress ? { poolAddress: own.poolAddress } : {}),
      note: `Drift of ${own.id} (our figure) from ${ref.id} (${t.label}). ${status}.`,
    });
    this.checks.push({
      ...base, driftId: d.id, drift, driftUnit: unit, tolerance: { aligned: t.aligned, conflict: t.conflict }, status,
      note: `${t.why} ${status === "aligned" ? `Within ${t.aligned}${u}.` : `Differs by ${drift > 0 ? "+" : ""}${drift}${u} (${status === "conflict" ? `beyond ${t.conflict}` : `over ${t.aligned}`}${u}).`}`,
    });
  }

  result(): CrossCheckResult {
    return { pack: { ...this.pack, observations: [...this.pack.observations, ...this.added] }, checks: this.checks };
  }
}

function sourceOf(res: SourceResponse, pointer: string): Source {
  const endpoint = res.source === "solana-rpc" ? `solana-rpc ${res.endpoint}` : `${res.source}:${res.endpoint}`;
  return { endpoint, query: res.query, pointer, retrievedAt: res.retrievedAt, snapshotDigest: res.digest, synthetic: res.synthetic };
}

const ok = (r: SourceResponse) => r.status === 200 && r.body !== null && r.body !== undefined;
const why = (r: SourceResponse) => `${SOURCE_LABEL[r.source]} gave no value (${r.error ?? "not reported for this token"}).`;

// ---- Readers for each source's response shape ----

interface DexPair {
  pairAddress?: string;
  baseToken?: { address?: string };
  quoteToken?: { address?: string };
  priceUsd?: string;
  priceNative?: string;
  txns?: { h24?: { buys?: number; sells?: number } };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
  liquidity?: { usd?: number };
  marketCap?: number;
}

function pairs(r: SourceResponse): DexPair[] {
  if (!ok(r)) return [];
  const b = r.body as unknown;
  const list = Array.isArray(b) ? b : Array.isArray((b as { pairs?: unknown })?.pairs) ? (b as { pairs: unknown[] }).pairs : [];
  return list.filter((p): p is DexPair => typeof p === "object" && p !== null);
}

function pairIndex(r: SourceResponse, address: string): number {
  return pairs(r).findIndex((p) => p.pairAddress === address);
}

function rpcSupply(r: SourceResponse): number | null {
  if (!ok(r)) return null;
  const v = (r.body as { result?: { value?: { uiAmountString?: string; uiAmount?: number } } })?.result?.value;
  return num(v?.uiAmountString ?? v?.uiAmount);
}

function rpcLargest(r: SourceResponse): number[] {
  if (!ok(r)) return [];
  const v = (r.body as { result?: { value?: Array<{ uiAmountString?: string; uiAmount?: number }> } })?.result?.value;
  return Array.isArray(v) ? v.map((a) => num(a.uiAmountString ?? a.uiAmount)).filter((n): n is number => n !== null).sort((x, y) => y - x) : [];
}

function jupiter(r: SourceResponse, mint: string): { usdPrice: number | null; priceChange24h: number | null } {
  const row = ok(r) ? ((r.body as Record<string, { usdPrice?: unknown; priceChange24h?: unknown }>)[mint] ?? undefined) : undefined;
  return { usdPrice: num(row?.usdPrice), priceChange24h: num(row?.priceChange24h) };
}

/**
 * The one Pyth USD feed for exactly this ticker ("Crypto.JUP/USD"); undefined when none or several.
 * Hermes answers a query with look-alikes ("Crypto.JUPUSD/USD", "Crypto.KBONK/USD", priced per
 * 1,000), and its feeds carry no base field (checked live 10 Dec), so the full symbol must match.
 */
interface JupiterToken {
  id?: string;
  circSupply?: unknown;
  holderCount?: unknown;
}

/** Jupiter's token record for exactly this mint (search can return look-alikes). */
function jupiterTokenRow(r: SourceResponse, mint: string): JupiterToken | undefined {
  if (!ok(r) || !Array.isArray(r.body)) return undefined;
  const i = (r.body as JupiterToken[]).findIndex((t) => t?.id === mint);
  return i < 0 ? undefined : (r.body as JupiterToken[])[i];
}
const jupiterTokenIndex = (r: SourceResponse, mint: string) =>
  Array.isArray(r.body) ? (r.body as JupiterToken[]).findIndex((t) => t?.id === mint) : -1;

function pythFeed(r: SourceResponse, symbol: string): string | undefined {
  if (!ok(r) || !Array.isArray(r.body)) return undefined;
  const want = `CRYPTO.${symbol.trim().toUpperCase()}/USD`;
  const hits = (r.body as Array<{ id?: string; attributes?: { symbol?: string; quote_currency?: string } }>).filter(
    (f) => typeof f.id === "string" && f.attributes?.symbol?.toUpperCase() === want && f.attributes?.quote_currency?.toUpperCase() === "USD",
  );
  return hits.length === 1 ? hits[0]!.id : undefined;
}

function pythPrice(r: SourceResponse): number | null {
  if (!ok(r)) return null;
  const p = (r.body as { parsed?: Array<{ price?: { price?: string; expo?: number } }> })?.parsed?.[0]?.price;
  const raw = num(p?.price);
  return raw !== null && typeof p?.expo === "number" ? raw * 10 ** p.expo : null;
}

// ---- Per-role checks ----

async function checkMarket(c: Checker, asset: ConfirmedAsset, s: IndependentSources): Promise<void> {
  const mint = asset.mint;
  const listed = c.obs("price");
  const [jup, dex, supply] = await Promise.all([s.jupiterPrice(mint), s.dexPairs(mint), s.tokenSupply(mint)]);
  const J = SOURCE_LABEL.jupiter;
  const D = SOURCE_LABEL.dexscreener;
  const R = SOURCE_LABEL["solana-rpc"];
  const isNum = (o: Observation | undefined): o is Observation => !!o && typeof o.value === "number";

  // Price: the listed aggregate when CoinGecko lists the coin, otherwise its deepest pool's price.
  const priceObs = listed ?? c.obs("pool_price");
  const jp = jupiter(jup, mint);
  let jupPriceObs: Observation | undefined;
  if (isNum(priceObs)) {
    if (jp.usdPrice !== null) {
      jupPriceObs = c.independent(priceObs, jup, `/${mint}/usdPrice`, jp.usdPrice, "Jupiter's price across Solana pools.");
      c.compare(priceObs, jupPriceObs, J, "relative", listed ? "" : "CoinGecko's figure is one pool; Jupiter's spans pools.");
    } else c.unverified(priceObs, J, why(jup));
  }
  const change = c.obs("price_change_24h");
  if (isNum(change)) {
    if (jp.priceChange24h !== null) {
      c.compare(change, c.independent(change, jup, `/${mint}/priceChange24h`, jp.priceChange24h, "Jupiter's 24-hour change."), J, "points");
    } else c.unverified(change, J, why(jup));
  }

  // Pyth, for a listed coin with exactly one USD feed of that symbol.
  if (isNum(listed)) {
    const feeds = await s.pythFeeds(asset.symbol);
    const id = pythFeed(feeds, asset.symbol);
    if (id) {
      const latest = await s.pythLatest(id);
      const pp = pythPrice(latest);
      if (pp !== null) c.compare(listed, c.independent(listed, latest, "/parsed/0/price/price", pp,
        `Pyth oracle feed ${id.slice(0, 10)}… matched on symbol ${asset.symbol}; a symbol match, not a mint match.`), SOURCE_LABEL.pyth, "relative");
      // Public Hermes answers feed searches keyless but refuses latest prices (HTTP 401, 10 Dec): say so.
      // A key without a data plan gets 403 "Not entitled" (verified 10 Dec): name that separately.
      else c.unverified(listed, SOURCE_LABEL.pyth, latest.status === 401
        ? "Pyth Hermes requires a key for latest prices (set PYTH_API_KEY); Jupiter still checks the price."
        : latest.status === 403
          ? "The Pyth key is not entitled to this feed (HTTP 403); Jupiter still checks the price."
          : why(latest));
    }
    // No unique feed is normal for long-tail tokens: Jupiter still checks the price.
  }

  // Supply and FDV from the mint itself.
  const total = c.obs("total_supply");
  const onchain = rpcSupply(supply);
  let supplyObs: Observation | undefined;
  if (isNum(total)) {
    if (onchain !== null) {
      supplyObs = c.independent(total, supply, "/result/value/uiAmountString", onchain, "Supply the mint account reports now, in whole tokens.");
      c.compare(total, supplyObs, R, "relative");
    } else c.unverified(total, R, why(supply));
  }
  const fdv = c.obs("fully_diluted_valuation");
  if (isNum(fdv)) {
    if (jupPriceObs && onchain !== null) {
      const sup = supplyObs ?? c.independent(fdv, supply, "/result/value/uiAmountString", onchain, "Supply the mint account reports now.");
      const v = round2((jupPriceObs.value as number) * onchain);
      const ind = c.computed(fdv, "fully_diluted_valuation_independent", v, `${jupPriceObs.id} × ${sup.id}`, [jupPriceObs, sup],
        "Jupiter price times on-chain supply.");
      c.compare(fdv, ind, `${J} × ${R}`, "relative", "CoinGecko may use max supply where the project reports one.");
    } else c.unverified(fdv, `${J} × ${R}`, jupPriceObs ? why(supply) : why(jup));
  }

  // Market cap and volume from DexScreener pairs.
  const list = pairs(dex);
  const mcap = c.obs("market_cap");
  if (isNum(mcap)) {
    // #114: the median over the token's own pairs, citing the pair nearest it. One mispriced pair
    // (a $3.28T JUP pair on 10 Dec) must not make a conflict.
    const own = list.map((p, i) => ({ p, i, v: num(p.marketCap) })).filter((x): x is { p: DexPair; i: number; v: number } => x.p.baseToken?.address === mint && x.v !== null && x.v > 0)
      .sort((x, y) => x.v - y.v);
    const mid = own.length ? own[Math.floor((own.length - 1) / 2)]! : undefined;
    const cg = mcap.value as number;
    if (mid && cg > 0 && (mid.v / cg > 100 || cg / mid.v > 100)) {
      c.unverified(mcap, D, `DexScreener's median pair market cap (${mid.v}) is more than 100 times away from CoinGecko's; implausible, so not used.`);
    } else if (mid) c.compare(mcap, c.independent(mcap, dex, `/${mid.i}/marketCap`, mid.v,
      `DexScreener's median market cap over ${own.length} pair(s) where this token is the base; its circulating supply is also an estimate, so treat as a sanity check.`), D, "relative");
    else c.unverified(mcap, D, list.length ? "DexScreener reports no market cap for this token." : why(dex));
  }
  const vol = c.obs("volume_24h");
  if (isNum(vol)) {
    const vols = list.map((p) => num(p.volume?.h24)).filter((n): n is number => n !== null);
    if (vols.length) {
      const sum = round2(vols.reduce((t, n) => t + n, 0));
      c.compare(vol, c.independent(vol, dex, "/*/volume/h24 (sum)", sum, `Sum of 24-hour volume over the ${vols.length} on-chain pairs DexScreener returned; off-chain venues excluded.`), D, "lower_bound");
    } else c.unverified(vol, D, why(dex));
  }

  // The deepest pool's own price and change.
  const pool = c.obs("pool_price");
  if (isNum(pool) && pool.poolAddress) {
    const i = pairIndex(dex, pool.poolAddress);
    const p = list[i];
    const side = p?.baseToken?.address === mint ? "base" : p?.quoteToken?.address === mint ? "quote" : undefined;
    const usd = num(p?.priceUsd);
    const native = num(p?.priceNative);
    const v = side === "base" ? usd : side === "quote" && usd !== null && native ? usd / native : null;
    if (v !== null) {
      c.compare(pool, c.independent(pool, dex, side === "base" ? `/${i}/priceUsd` : `/${i}/priceUsd ÷ /${i}/priceNative`, v,
        `Same pool on DexScreener; asset is the ${side} token.`), D, "relative");
    } else c.unverified(pool, D, i < 0 ? `DexScreener did not return pool ${pool.poolAddress}.` : why(dex));
    const pch = c.obs("pool_price_change_24h", pool.poolAddress);
    if (isNum(pch)) {
      const ch = side === "base" ? num(p?.priceChange?.h24) : null;
      if (ch !== null) c.compare(pch, c.independent(pch, dex, `/${i}/priceChange/h24`, ch, "Same pool on DexScreener."), D, "points");
      else c.unverified(pch, D, side === "quote" ? "DexScreener reports the change of the pool's base token only." : `DexScreener did not return pool ${pool.poolAddress}.`);
    }
  }

  // Circulating supply: Jupiter's own estimate (no on-chain truth exists; it depends on which wallets count as locked).
  const circ = c.obs("circulating_supply");
  if (isNum(circ)) {
    const jt = await s.jupiterToken(mint);
    const v = num(jupiterTokenRow(jt, mint)?.circSupply);
    if (v !== null) c.compare(circ, c.independent(circ, jt, `/${jupiterTokenIndex(jt, mint)}/circSupply`, v,
      "Jupiter's circulating supply; each provider decides which wallets count as locked."), SOURCE_LABEL["jupiter-tokens"], "relative");
    else c.unverified(circ, SOURCE_LABEL["jupiter-tokens"], ok(jt) ? "Jupiter has no circulating supply for this token." : why(jt));
  }
  const max = c.obs("max_supply");
  if (max && max.value !== null) c.unverified(max, "none", NO_METHOD.max_supply!);
}

async function checkLiquidity(c: Checker, asset: ConfirmedAsset, s: IndependentSources, pack: EvidencePack): Promise<void> {
  const dex = await s.dexPairs(asset.mint);
  const D = SOURCE_LABEL.dexscreener;
  const list = pairs(dex);
  for (const o of pack.observations) {
    if (!o.poolAddress || typeof o.value !== "number") continue;
    const i = pairIndex(dex, o.poolAddress);
    const p = list[i];
    const read: Record<string, [string, number | null, string]> = {
      pool_reserve: [`/${i}/liquidity/usd`, num(p?.liquidity?.usd), "Same pool's liquidity on DexScreener (both sides, USD)."],
      pool_volume_24h: [`/${i}/volume/h24`, num(p?.volume?.h24), "Same pool's 24-hour volume on DexScreener."],
      pool_buys_24h: [`/${i}/txns/h24/buys`, num(p?.txns?.h24?.buys), "Same pool's 24-hour buys on DexScreener."],
      pool_sells_24h: [`/${i}/txns/h24/sells`, num(p?.txns?.h24?.sells), "Same pool's 24-hour sells on DexScreener."],
    };
    const r = read[o.metric];
    if (!r) continue;
    if (r[1] !== null) c.compare(o, c.independent(o, dex, r[0], r[1], r[2]), D, "relative");
    else c.unverified(o, D, i < 0 && ok(dex) ? `DexScreener did not return pool ${o.poolAddress}.` : why(dex));
  }
}

const authorityValue = (v: unknown) => (v === null || v === undefined ? undefined : String(v));

async function checkSafety(c: Checker, asset: ConfirmedAsset, s: IndependentSources): Promise<void> {
  const R = SOURCE_LABEL["solana-rpc"];
  // Authorities: CoinGecko's report against the mint account the Researcher already read.
  for (const [metric, chain] of [["mint_authority", "onchain_mint_authority"], ["freeze_authority", "onchain_freeze_authority"]] as const) {
    const cg = c.obs(metric);
    if (!cg || cg.value === null) continue;
    const on = c.obs(chain);
    const a = authorityValue(cg.value)!;
    const b = authorityValue(on?.value);
    if (!on || b === undefined) {
      c.unverified(cg, R, "The mint account could not be read, so CoinGecko's report stands unchecked.");
      continue;
    }
    const same = a === b || (a === "live" && b !== "none");
    c.checks.push({
      metric, observationId: cg.id, coingecko: a, independent: b, independentId: on.id, source: R,
      status: same ? "aligned" : "conflict",
      note: same ? "The mint account agrees." : `CoinGecko reports "${a}" but the mint account says "${b}".`,
    });
  }
  const top10 = c.obs("top10_holder_share");
  const largest = c.obs("largest_holder_share");
  const wanted = [top10, largest].some((o) => o && typeof o.value === "number");
  if (wanted) {
    const [sup, big] = await Promise.all([s.tokenSupply(asset.mint), s.largestAccounts(asset.mint)]);
    const supply = rpcSupply(sup);
    const accounts = rpcLargest(big);
    const caveat = "RPC counts token accounts, not owners: pool vaults and exchange wallets are included.";
    for (const [o, n] of [[top10, 10], [largest, 1]] as const) {
      if (!o || typeof o.value !== "number") continue;
      if (supply && accounts.length) {
        const share = round2((accounts.slice(0, n).reduce((t, x) => t + x, 0) / supply) * 100);
        const ind = c.independent(o, big, n === 1 ? "/result/value/0/uiAmountString" : "/result/value/0..9/uiAmountString (sum ÷ supply)", share,
          `Largest ${n === 1 ? "account" : `${Math.min(n, accounts.length)} accounts`} as a share of on-chain supply. ${caveat}`);
        c.compare(o, ind, R, "points");
      } else c.unverified(o, R, why(supply ? big : sup));
    }
  }
  // Holder count: Jupiter's indexed count (it counts owners above dust; CoinGecko's rule may differ).
  const holders = c.obs("holder_count");
  if (holders && typeof holders.value === "number") {
    const jt = await s.jupiterToken(asset.mint);
    const v = num(jupiterTokenRow(jt, asset.mint)?.holderCount);
    if (v !== null) c.compare(holders, c.independent(holders, jt, `/${jupiterTokenIndex(jt, asset.mint)}/holderCount`, v,
      "Jupiter's holder count; providers differ on dust and program-owned accounts."), SOURCE_LABEL["jupiter-tokens"], "relative");
    else c.unverified(holders, SOURCE_LABEL["jupiter-tokens"], ok(jt) ? "Jupiter has no holder count for this token." : why(jt));
  }
  const gt = c.obs("gt_score");
  if (gt && gt.value !== null) c.unverified(gt, "none", NO_METHOD.gt_score!);
}

/**
 * CoinGecko as the check on figures the Researcher computed or picked (issue #113). Both values
 * are already in the pack, so this needs no call. Only the deepest pool's price is checked.
 */
function checkOurs(c: Checker, pack: EvidencePack): void {
  try {
    for (const [metric, t] of Object.entries(OWN_TOLERANCE)) {
      const own = pack.observations.find((o) => o.metric === metric && o.coverage === "present" && typeof o.value === "number");
      if (!own) continue;
      const ref = pack.observations.find((o) => o.metric === t.against);
      if (ref && ref.coverage === "present" && typeof ref.value === "number") c.ours(own, ref);
      else c.checks.push({ metric, observationId: own.id, coingecko: null, independent: own.value as number, source: t.label, subject: "ours",
        status: "unverified", note: `${t.label} gave no comparable figure (${ref ? ref.note ?? ref.coverage : "not fetched"}).` });
    }
  } catch {
    // Never cost the brief.
  }
}

/**
 * Cross-check one pack. Never throws: a failing source makes figures unverified.
 * Returns the pack with independent and drift observations appended, and the checks.
 */
export async function crossCheck(pack: EvidencePack, asset: ConfirmedAsset, sources: IndependentSources): Promise<CrossCheckResult> {
  const c = new Checker(pack);
  try {
    if (pack.role === "market") await checkMarket(c, asset, sources);
    else if (pack.role === "liquidity") await checkLiquidity(c, asset, sources, pack);
    else await checkSafety(c, asset, sources);
  } catch {
    // A malformed response must not cost the brief: keep what was checked so far.
  }
  checkOurs(c, pack);
  return c.result();
}

const RANK: Record<Agreement, number> = { unverified: 0, aligned: 1, drift: 2, conflict: 3 };

/**
 * The Researcher's reading of a finding: the worst agreement among the figures it cites.
 * conflict → low, drift → medium, all aligned → high, nothing checked → unchecked. Derived
 * figures carry the agreement of their inputs.
 * Only passed findings get a confidence; the claim checker's verdict is not changed.
 */
export function confidenceOf(f: CheckedFinding, checks: CrossCheck[], observations: Observation[] = []): FindingConfidence | undefined {
  if (f.status !== "ok") return undefined;
  const ids = new Set([...f.claims.map((c) => c.observationId), ...citedIds(f.text)]);
  // A derived figure (a sum of pool reserves, a supply share) is only as sound as its inputs.
  const byId = new Map(observations.map((o) => [o.id, o] as const));
  const queue = [...ids];
  while (queue.length) {
    for (const input of byId.get(queue.pop()!)?.derivation?.inputs ?? []) if (!ids.has(input)) { ids.add(input); queue.push(input); }
  }
  const hit = checks.filter((k) => ids.has(k.observationId) || (k.independentId && ids.has(k.independentId)) || (k.driftId && ids.has(k.driftId)));
  const graded = hit.filter((k) => k.status !== "unverified");
  if (!graded.length) return { level: "unchecked", reasons: hit.map((k) => `${k.metric} [${k.observationId}]: ${k.note}`) };
  const worst = graded.reduce((w, k) => (RANK[k.status] > RANK[w] ? k.status : w), "aligned" as Agreement);
  const level = worst === "conflict" ? "low" : worst === "drift" ? "medium" : "high";
  const reasons = graded.filter((k) => k.status !== "aligned").map((k) => `${k.metric} [${k.observationId}]: ${k.note}`);
  return { level, reasons };
}

/** Counts by agreement, for the event stream and the brief header. */
export function tally(checks: CrossCheck[]): Record<Agreement, number> {
  const t: Record<Agreement, number> = { aligned: 0, drift: 0, conflict: 0, unverified: 0 };
  for (const k of checks) t[k.status]++;
  return t;
}

export { SOURCE_LABEL, type SourceName };
