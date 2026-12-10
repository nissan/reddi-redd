import { addressFromId, LP_REMOVAL_FLOOR_USD, num, resources, type CgResponse, type CoinGeckoClient } from "./evidence/coingecko.ts";
import type { ConfirmedAsset, Coverage, EvidencePack, Observation, ObservationValue, Source } from "./evidence/types.ts";
import { issuerControls, type MintReader } from "./equity/mint.ts";
import { sanitizeUpstreamText } from "./claims.ts";

function source(res: CgResponse, pointer: string): Source {
  return {
    endpoint: res.path,
    query: res.query,
    pointer,
    retrievedAt: res.retrievedAt,
    snapshotDigest: res.digest,
    synthetic: res.synthetic,
  };
}

/** Read a JSON pointer ("/a/0/b") and say whether the field was present, null or missing. */
export function readPointer(body: unknown, pointer: string): { value: unknown; coverage: Coverage } {
  let cur: unknown = body;
  for (const raw of pointer.split("/").slice(1)) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (cur === null || typeof cur !== "object" || !(key in (cur as object))) return { value: undefined, coverage: "missing" };
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur === null ? { value: null, coverage: "null" } : { value: cur, coverage: "present" };
}

class PackBuilder {
  readonly observations: Observation[] = [];
  constructor(private readonly role: EvidencePack["role"], private readonly asset: ConfirmedAsset) {}

  add(
    res: CgResponse,
    pointer: string,
    metric: string,
    unit: string,
    opts: {
      numeric?: boolean;
      poolAddress?: string;
      coinId?: string;
      observedAtPointer?: string;
      note?: string;
      nullMeans?: ObservationValue;
    } = {},
  ): Observation {
    const read = readPointer(res.body, pointer);
    let value: ObservationValue = null;
    let coverage = read.coverage;
    if (read.coverage === "present") {
      if (opts.numeric) {
        value = num(read.value);
        if (value === null) coverage = "missing";
      } else {
        value = read.value as ObservationValue;
      }
    } else if (read.coverage === "null" && opts.nullMeans !== undefined) {
      value = opts.nullMeans;
    }
    const observedAt = opts.observedAtPointer ? readPointer(res.body, opts.observedAtPointer).value : undefined;
    const obs: Observation = {
      id: `${this.role[0]!.toUpperCase()}${this.observations.length + 1}`,
      chain: "solana",
      mint: this.asset.mint,
      metric,
      unit,
      value,
      coverage,
      source: source(res, pointer),
      ...(opts.poolAddress ? { poolAddress: opts.poolAddress } : {}),
      ...(opts.coinId ? { coinId: opts.coinId } : {}),
      ...(typeof observedAt === "string" ? { observedAt } : {}),
      ...(opts.note ? { note: opts.note } : {}),
    };
    this.observations.push(obs);
    return obs;
  }

  /**
   * Authorities arrive as "yes"/"no" strings on the live API, and as an address or
   * null elsewhere. Normalise to "none", "live" or the address; missing stays unknown.
   */
  authority(res: CgResponse, pointer: string, metric: string): Observation {
    const read = readPointer(res.body, pointer);
    let value: ObservationValue = null;
    let coverage: Coverage = read.coverage;
    if (read.coverage === "null") value = "none";
    else if (read.coverage === "present") {
      const raw = read.value;
      if (raw === false || (typeof raw === "string" && /^(no|none|false)$/i.test(raw))) value = "none";
      else if (raw === true || (typeof raw === "string" && /^(yes|true)$/i.test(raw))) value = "live";
      else if (typeof raw === "string" && raw.trim()) value = raw.trim();
      else coverage = "missing";
    }
    const obs: Observation = {
      id: `${this.role[0]!.toUpperCase()}${this.observations.length + 1}`,
      chain: "solana",
      mint: this.asset.mint,
      metric,
      unit: "authority",
      value,
      coverage,
      source: source(res, pointer),
      note: "\"none\" means no authority is set; \"live\" means one is set (address not reported); missing means unknown.",
    };
    this.observations.push(obs);
    return obs;
  }

  /** Mint and freeze authority as the mint account states them over Solana RPC; a failed read is "missing", never "none". */
  async onChainAuthorities(reader: MintReader): Promise<void> {
    let acct: Awaited<ReturnType<MintReader["read"]>> | undefined;
    try {
      acct = await reader.read(this.asset.mint);
    } catch {
      acct = undefined;
    }
    const controls = acct ? issuerControls(acct) : undefined;
    for (const [metric, field] of [["onchain_mint_authority", "mintAuthority"], ["onchain_freeze_authority", "freezeAuthority"]] as const) {
      const parsed = Boolean(controls?.parsed);
      const value = parsed ? (controls![field] ?? "none") : null;
      this.observations.push({
        id: `${this.role[0]!.toUpperCase()}${this.observations.length + 1}`,
        chain: "solana",
        mint: this.asset.mint,
        metric,
        unit: "authority",
        value,
        coverage: parsed ? "present" : "missing",
        source: {
          endpoint: "solana-rpc getAccountInfo",
          query: { account: this.asset.mint, encoding: "jsonParsed", rpc: acct?.rpc ?? "unreachable" },
          pointer: `/result/value/data/parsed/info/${field}`,
          retrievedAt: acct?.retrievedAt ?? new Date().toISOString(),
          snapshotDigest: acct?.digest ?? "0".repeat(64),
          synthetic: acct?.synthetic ?? false,
        },
        note: parsed ? "Read from the mint account on Solana mainnet; \"none\" means no authority is set." : "The mint account could not be read over Solana RPC; unknown, not none.",
      });
    }
  }

  unavailable(res: CgResponse, metric: string, unit: string, coverage: Coverage, note: string): Observation {
    const obs: Observation = {
      id: `${this.role[0]!.toUpperCase()}${this.observations.length + 1}`,
      chain: "solana",
      mint: this.asset.mint,
      metric,
      unit,
      value: null,
      coverage,
      source: source(res, ""),
      note,
    };
    this.observations.push(obs);
    return obs;
  }

  derived(metric: string, unit: string, value: number, formula: string, inputs: Observation[], rounding: string, note?: string): Observation {
    const first = inputs[0]!;
    const obs: Observation = {
      id: `${this.role[0]!.toUpperCase()}${this.observations.length + 1}`,
      chain: "solana",
      mint: this.asset.mint,
      metric,
      unit,
      value,
      coverage: "present",
      source: { ...first.source, pointer: "(derived)" },
      derivation: { formula, inputs: inputs.map((o) => o.id), rounding },
      ...(note ? { note } : {}),
    };
    this.observations.push(obs);
    return obs;
  }

  /**
   * A value the Researcher counted or summed over one response's list (issue #113). The pointer
   * names the list and the rule, so the figure can be recomputed from the stored response.
   */
  aggregate(res: CgResponse, pointer: string, metric: string, unit: string, value: number, note: string, poolAddress?: string): Observation {
    const obs: Observation = {
      id: `${this.role[0]!.toUpperCase()}${this.observations.length + 1}`,
      chain: "solana",
      mint: this.asset.mint,
      metric,
      unit,
      value,
      coverage: "present",
      source: source(res, pointer),
      ...(poolAddress ? { poolAddress } : {}),
      note,
    };
    this.observations.push(obs);
    return obs;
  }

  /** Add only when the response carries the field (present or explicit null); detail fields stay out otherwise. */
  optional(res: CgResponse, pointer: string, metric: string, unit: string, opts: Parameters<PackBuilder["add"]>[4] = {}): Observation | undefined {
    if (res.status !== 200 || readPointer(res.body, pointer).coverage === "missing") return undefined;
    return this.add(res, pointer, metric, unit, opts);
  }

  /** A whole endpoint that gave nothing usable: say why, once. */
  refused(res: CgResponse, metric: string, unit: string, what: string, extra?: string): Observation {
    const plan = res.status === 401 || res.status === 403;
    // Notes carry no digits: a specialist that repeats one would cite a number with no evidence.
    const why = res.status === 404 ? "found nothing" : res.status === 400 ? "does not cover this token or pool" : res.status === 429 ? "was rate limited" : "was refused or failed";
    return this.unavailable(res, metric, unit, denial(res.status),
      plan ? `${what} needs an Analyst plan or above.` : extra ?? `${what} ${why}.`);
  }

  pack(): EvidencePack {
    return { role: this.role, mint: this.asset.mint, observations: this.observations };
  }
}

function denial(status: number): Coverage {
  if (status === 401 || status === 403) return "unavailable_plan";
  if (status === 404) return "missing";
  return "denied";
}

/** Index of the pool in a token-pools response, and which side the asset is on. */
function locatePool(body: unknown, mint: string, address: string): { index: number; side: "base" | "quote" } | undefined {
  const rows = resources(body);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    if (String(r.attributes?.address ?? addressFromId(r.id)) !== address) continue;
    const side = addressFromId(r.relationships?.quote_token?.data?.id ?? undefined) === mint ? "quote" : "base";
    return { index: i, side };
  }
  return undefined;
}

/**
 * Supply and sector from the contract response the market pack already fetched (issue #80):
 * no extra call. Absent fields stay missing; a null max supply stays null (no cap reported).
 */
function supplyAndSector(b: PackBuilder, contract: CgResponse, coinId: string): void {
  const md = "/market_data";
  if (readPointer(contract.body, md).coverage !== "present") return;
  const circ = b.add(contract, `${md}/circulating_supply`, "circulating_supply", "count", { numeric: true, coinId,
    note: "Tokens CoinGecko counts as circulating; may rest on the project's own report." });
  const total = b.add(contract, `${md}/total_supply`, "total_supply", "count", { numeric: true, coinId });
  b.add(contract, `${md}/max_supply`, "max_supply", "count", { numeric: true, coinId, nullMeans: "no maximum reported" });
  b.add(contract, `${md}/fully_diluted_valuation/usd`, "fully_diluted_valuation", "USD", { numeric: true, coinId,
    note: "Price times total (or max) supply as CoinGecko computes it; not a market price." });
  if (typeof circ.value === "number" && typeof total.value === "number" && total.value > 0 && circ.value >= 0) {
    const share = Math.round((circ.value / total.value) * 10000) / 100;
    b.derived("circulating_share", "percent", share, `${circ.id} / ${total.id} × 100`, [circ, total], "2 decimal places",
      "Circulating as a share of total supply. CoinGecko gives no unlock schedule, so when the rest unlocks is unknown.");
  }
  const cats = readPointer(contract.body, "/categories");
  if (cats.coverage === "present" && Array.isArray(cats.value)) {
    const names = cats.value.filter((c): c is string => typeof c === "string" && c.trim() !== "")
      .map((c) => sanitizeUpstreamText(c).text.trim()).slice(0, 8);
    if (names.length) {
      const o = b.add(contract, "/categories", "coingecko_categories", "text", { coinId,
        note: "Sectors CoinGecko files the coin under, as listed; not a judgement of the narrative." });
      o.value = names.join("; ");
    }
  }
}

// ---------- More of CoinGecko per specialist (issue #113, docs/COINGECKO-API.md) ----------
// Everything below is appended after a pack's existing observations, so recorded evidence IDs keep
// their meaning. A refused, empty or malformed response gives a missing observation, never a guess.

/** A transport error on an added endpoint must not cost the brief: it becomes a failed response. */
async function safe(p: Promise<CgResponse>): Promise<CgResponse> {
  try {
    return await p;
  } catch {
    return { status: 0, body: null, retrievedAt: new Date().toISOString(), digest: "0".repeat(64), synthetic: false, path: "(transport error)", query: {} };
  }
}

const DAY_MS = 86_400_000;
const pct = (n: number) => Math.round(n * 100) / 100;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const attrs = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (((v as { attributes?: unknown }).attributes ?? {}) as Record<string, unknown>) : {};

/** First and last points of a [time, value] series as cited observations, and the change between them. */
function seriesChange(b: PackBuilder, res: CgResponse, listPointer: string, list: unknown[], valueIndex: number,
  metric: string, unit: string, label: string, coinId?: string): void {
  const rows = list.map((r, i) => ({ i, t: Array.isArray(r) ? (typeof r[0] === "string" ? Date.parse(r[0]) : Number(r[0])) : NaN }))
    .filter((r) => Number.isFinite(r.t));
  if (rows.length < 2) {
    b.unavailable(res, `${metric}_change`, "percent", "missing", `${label}: fewer than two points returned.`);
    return;
  }
  // Order is not documented for every series, so pick the earliest and latest by timestamp.
  const first = rows.reduce((a, r) => (r.t < a.t ? r : a));
  const last = rows.reduce((a, r) => (r.t > a.t ? r : a));
  const when = (t: number) => new Date(t < 1e12 ? t * 1000 : t).toISOString();
  const o1 = b.add(res, `${listPointer}/${first.i}/${valueIndex}`, `${metric}_start`, unit, { numeric: true, ...(coinId ? { coinId } : {}),
    note: `${label}: earliest point returned.` });
  o1.observedAt = when(first.t);
  const o2 = b.add(res, `${listPointer}/${last.i}/${valueIndex}`, `${metric}_end`, unit, { numeric: true, ...(coinId ? { coinId } : {}),
    note: `${label}: latest point returned.` });
  o2.observedAt = when(last.t);
  if (typeof o1.value === "number" && typeof o2.value === "number" && o1.value > 0) {
    b.derived(`${metric}_change`, "percent", pct(((o2.value - o1.value) / o1.value) * 100), `(${o2.id} − ${o1.id}) / ${o1.id} × 100`,
      [o1, o2], "2 decimal places", `${label}: change from the earliest to the latest point returned.`);
  }
}

async function marketMore(b: PackBuilder, client: CoinGeckoClient, asset: ConfirmedAsset, coinId: string | undefined): Promise<void> {
  // Fetch in parallel (the client caches each request), then build in a fixed order so IDs are stable.
  await Promise.allSettled([client.tokenData(asset.mint), coinId ? client.coinChart(coinId) : client.tokenOhlcv(asset.mint), client.global(),
    ...(coinId ? [client.supplyBreakdown(coinId), client.tickers(coinId), client.insights(coinId)] : [])]);
  // Aggregate on-chain figures for the token across its pools (one call, all plans).
  const td = await safe(client.tokenData(asset.mint));
  if (td.status === 200) {
    const a = "/data/attributes";
    b.add(td, `${a}/price_usd`, "onchain_price", "USD", { numeric: true,
      note: "GeckoTerminal's price for the token across its pools; the reference for the deepest-pool price." });
    b.add(td, `${a}/fdv_usd`, "onchain_fdv", "USD", { numeric: true, note: "On-chain price × total supply as GeckoTerminal computes it." });
    b.add(td, `${a}/market_cap_usd`, "onchain_market_cap", "USD", { numeric: true,
      note: "Only reported when circulating supply is known; null means not reported, not zero." });
    b.add(td, `${a}/volume_usd/h24`, "onchain_volume_24h", "USD", { numeric: true, note: "Decentralised exchange volume only." });
  } else b.refused(td, "onchain_price", "USD", "Token data");

  // 30-day trend: the coin chart when CoinGecko lists the coin, on-chain daily candles otherwise.
  if (coinId) {
    const ch = await safe(client.coinChart(coinId));
    if (ch.status === 200) seriesChange(b, ch, "/prices", arr((ch.body as { prices?: unknown })?.prices), 1, "price_30d", "USD", "Daily price over the last month (CoinGecko)", coinId);
    else b.refused(ch, "price_30d_change", "percent", "Coin chart");
  } else {
    const oh = await safe(client.tokenOhlcv(asset.mint));
    if (oh.status === 200) {
      const list = arr(attrs((oh.body as { data?: unknown })?.data).ohlcv_list);
      seriesChange(b, oh, "/data/attributes/ohlcv_list", list, 4, "price_30d", "USD", "Daily on-chain close over the last month (GeckoTerminal)");
    } else b.refused(oh, "price_30d_change", "percent", "Token OHLCV");
  }

  if (coinId) {
    // Supply breakdown: who holds the supply CoinGecko does not count as circulating.
    const sb = await safe(client.supplyBreakdown(coinId));
    if (sb.status === 200) {
      const circ = b.add(sb, "/supply_data/circulating_supply", "breakdown_circulating_supply", "count", { numeric: true, coinId });
      const total = b.add(sb, "/supply_data/total_supply", "breakdown_total_supply", "count", { numeric: true, coinId });
      b.add(sb, "/supply_data/non_circulating_supply", "non_circulating_supply", "count", { numeric: true, coinId,
        note: "Supply CoinGecko attributes to locked, treasury or team wallets." });
      if (typeof circ.value === "number" && typeof total.value === "number" && total.value > 0) {
        b.derived("breakdown_circulating_share", "percent", pct((circ.value / total.value) * 100), `${circ.id} / ${total.id} × 100`,
          [circ, total], "2 decimal places", "Circulating share as the supply breakdown states it.");
      }
      const wallets = arr((sb.body as { non_circulating_wallets?: unknown })?.non_circulating_wallets);
      if (wallets.length) {
        let top = 0;
        wallets.forEach((w, i) => {
          const v = num((w as { percentage_of_total_supply?: unknown })?.percentage_of_total_supply);
          const best = num((wallets[top] as { percentage_of_total_supply?: unknown })?.percentage_of_total_supply);
          if (v !== null && (best === null || v > best)) top = i;
        });
        const label = b.add(sb, `/non_circulating_wallets/${top}/label`, "largest_locked_wallet", "text", { coinId,
          note: "CoinGecko's label for the largest non-circulating wallet." });
        if (typeof label.value === "string") label.value = sanitizeUpstreamText(label.value).text;
        b.add(sb, `/non_circulating_wallets/${top}/percentage_of_total_supply`, "largest_locked_wallet_share", "percent", { numeric: true, coinId });
        const anomalies = wallets.filter((w) => (w as { anomaly?: unknown })?.anomaly === true).length;
        if (anomalies) b.aggregate(sb, "/non_circulating_wallets (count where anomaly = true)", "locked_wallet_anomalies", "count", anomalies,
          "CoinGecko flags these wallet balances as unreliable; circulating supply falls back to the last good balance.");
      }
    } else b.refused(sb, "non_circulating_supply", "count", "Supply breakdown",
      sb.status === 404 ? "CoinGecko has no supply breakdown for this coin." : undefined);

    // Where the coin trades: venue count, the top venue's share of the sampled volume, and stale or anomalous tickers.
    const tk = await safe(client.tickers(coinId));
    if (tk.status === 200) {
      const tickers = arr((tk.body as { tickers?: unknown })?.tickers);
      // Tickers CoinGecko flags as anomalous or stale count toward venues but not toward volume: a wash-traded venue
      // would otherwise be named the busiest (seen live on JUP, 10 Dec).
      const flaggedTicker = (t: unknown) => (t as { is_anomaly?: unknown })?.is_anomaly === true || (t as { is_stale?: unknown })?.is_stale === true;
      const vols = tickers.map((t) => flaggedTicker(t) ? 0 : num((t as { converted_volume?: { usd?: unknown } })?.converted_volume?.usd) ?? 0);
      const sum = vols.reduce((x, v) => x + v, 0);
      const venues = new Set(tickers.map((t) => (t as { market?: { identifier?: unknown } })?.market?.identifier).filter((x) => typeof x === "string"));
      b.aggregate(tk, "/tickers (distinct market.identifier, first page by volume)", "ticker_venues", "count", venues.size,
        "Distinct venues in CoinGecko's first page of tickers, busiest first; centralised and decentralised together.");
      if (tickers.length && sum > 0) {
        const i = vols.indexOf(Math.max(...vols));
        const venue = b.add(tk, `/tickers/${i}/market/name`, "top_venue", "text", { coinId });
        if (typeof venue.value === "string") venue.value = sanitizeUpstreamText(venue.value).text;
        b.aggregate(tk, `/tickers/${i}/converted_volume/usd ÷ sum(/tickers/*/converted_volume/usd, not anomalous or stale)`, "top_venue_volume_share", "percent",
          pct((vols[i]! / sum) * 100), "The busiest venue's share of the volume on the first page of tickers, leaving out tickers CoinGecko flags as anomalous or stale.");
        b.add(tk, `/tickers/${i}/bid_ask_spread_percentage`, "top_venue_spread", "percent", { numeric: true, coinId });
        const flagged = tickers.filter(flaggedTicker).length;
        b.aggregate(tk, "/tickers (count where is_anomaly or is_stale)", "stale_or_anomalous_tickers", "count", flagged,
          "Tickers CoinGecko marks stale or anomalous; their volume may not be real.");
      }
    } else b.refused(tk, "ticker_venues", "count", "Coin tickers");

    // CoinGecko's own analyst notes on the coin (Analyst+ since 6 Oct). Titles only; upstream text is sanitised.
    const ins = await safe(client.insights(coinId));
    if (ins.status === 200 && Array.isArray(ins.body)) {
      const titles = (ins.body as Array<{ title?: unknown; posted_at?: unknown }>).slice(0, 3)
        .filter((x) => typeof x?.title === "string")
        .map((x) => `${sanitizeUpstreamText(String(x.title)).text}${typeof x.posted_at === "string" ? ` (${x.posted_at.slice(0, 10)})` : ""}`);
      if (titles.length) {
        const o = b.aggregate(ins, "/0..2/title", "coingecko_insights", "text", 0, "Latest CoinGecko insights on this coin, as titled; context, not evidence of a fact.");
        o.value = titles.join("; ");
      } else b.unavailable(ins, "coingecko_insights", "text", "missing", "CoinGecko has no recent insight on this coin.");
    } else b.refused(ins, "coingecko_insights", "text", "Coin insights");
  }

  // Market backdrop: CoinGecko's crypto fear and greed index (all plans, since 28 Oct).
  const gl = await safe(client.global());
  if (gl.status === 200) {
    b.add(gl, "/data/fear_and_greed_index/value", "fear_and_greed", "index/100", { numeric: true,
      note: "Market-wide sentiment, not about this token." });
    b.add(gl, "/data/fear_and_greed_index/sentiment", "fear_and_greed_label", "text");
  } else b.refused(gl, "fear_and_greed", "index/100", "Global market data");
}

async function liquidityMore(b: PackBuilder, client: CoinGeckoClient, asset: ConfirmedAsset): Promise<void> {
  const deep = asset.pools[0];
  const lpPick = asset.pools.find((p) => /pump|damm/i.test(p.dex)) ?? deep;
  await Promise.allSettled([client.tokenData(asset.mint), client.tokenTrades(asset.mint), client.topTraders(asset.mint),
    ...(deep ? [client.pool(deep.address)] : []), ...(lpPick ? [client.liquidityRemovals(lpPick.address)] : [])]);
  const td = await safe(client.tokenData(asset.mint));
  if (td.status === 200) b.add(td, "/data/attributes/total_reserve_in_usd", "onchain_total_reserve", "USD", { numeric: true,
    note: "GeckoTerminal's total reserve across all the token's pools; the check on our summed sample." });
  else b.refused(td, "onchain_total_reserve", "USD", "Token data");

  const deepest = asset.pools[0];
  if (deepest) {
    const pl = await safe(client.pool(deepest.address));
    const a = "/data/attributes";
    if (pl.status === 200) {
      const o = { numeric: true, poolAddress: deepest.address };
      b.optional(pl, `${a}/transactions/h24/unique_traders`, "pool_unique_traders_24h", "count", { ...o,
        note: "Distinct wallets that traded this pool in 24 hours (a CoinGecko field added in December)." });
      b.optional(pl, `${a}/transactions/h24/buyers`, "pool_buyers_24h", "count", o);
      b.optional(pl, `${a}/transactions/h24/sellers`, "pool_sellers_24h", "count", o);
      b.optional(pl, `${a}/locked_liquidity_percentage`, "pool_locked_liquidity", "percent", { ...o,
        note: "Share of the pool's liquidity CoinGecko reports as locked (updated daily); null means not reported, not zero." });
    } else b.refused(pl, "pool_unique_traders_24h", "count", "Pool data");

    // Large LP removals. CoinGecko reports these for PumpSwap and Meteora DAMM v2 pools only.
    const lpPool = asset.pools.find((p) => /pump|damm/i.test(p.dex)) ?? deepest;
    const lp = await safe(client.liquidityRemovals(lpPool.address));
    if (lp.status === 200) {
      const since = Date.parse(lp.retrievedAt) - 7 * DAY_MS;
      const events = arr((lp.body as { data?: unknown })?.data).map(attrs)
        .filter((e) => e.kind === "remove" && Date.parse(String(e.block_timestamp)) >= since);
      const usd = events.reduce((t, e) => t + (num(e.volume_in_usd) ?? 0), 0);
      const capped = arr((lp.body as { data?: unknown })?.data).length >= 50;
      const note = `Large liquidity removals (ten thousand USD or more each) from ${lpPool.name} on ${lpPool.dex} in the week before retrieval.${capped ? " The page was full, so this is a lower bound." : ""}`;
      b.aggregate(lp, `/data (kind = remove, block_timestamp within 7 days, volume_in_usd ≥ ${LP_REMOVAL_FLOOR_USD})`, "lp_large_removals_7d", "count", events.length, note, lpPool.address);
      b.aggregate(lp, "/data/*/attributes/volume_in_usd (sum, same filter)", "lp_large_removals_7d_usd", "USD", pct(usd), note, lpPool.address);
    } else b.refused(lp, "lp_large_removals_7d", "count", "Liquidity events",
      lp.status === 400 ? `CoinGecko reports liquidity events only for PumpSwap and Meteora DAMM v2 pools; ${lpPool.name} is on ${lpPool.dex}.` : undefined);
  }

  // Wash-trading signal: share of the latest trades' volume that CoinGecko flags as anomalous.
  const tr = await safe(client.tokenTrades(asset.mint));
  if (tr.status === 200) {
    const trades = arr((tr.body as { data?: unknown })?.data).map(attrs);
    const vol = (t: Record<string, unknown>) => num(t.volume_in_usd) ?? 0;
    const total = trades.reduce((x, t) => x + vol(t), 0);
    const odd = trades.filter((t) => t.is_anomalous === true);
    b.aggregate(tr, "/data (count, last 24 hours, latest 300, anomalous included)", "trades_sampled_24h", "count", trades.length,
      "Latest trades across all pools in the last day (one page).");
    if (total > 0) b.aggregate(tr, "/data/*/attributes/volume_in_usd where is_anomalous ÷ all", "anomalous_volume_share", "percent",
      pct((odd.reduce((x, t) => x + vol(t), 0) / total) * 100), "Share of the sampled trade volume CoinGecko flags as anomalous (likely wash or bot trades).");
  } else b.refused(tr, "anomalous_volume_share", "percent", "Token trades");

  // Who trades it: the most profitable traders and whether they still hold.
  const tt = await safe(client.topTraders(asset.mint));
  if (tt.status === 200) {
    const traders = arr(attrs((tt.body as { data?: unknown })?.data).traders);
    if (traders.length) {
      b.add(tt, "/data/attributes/traders/0/realized_pnl_usd", "top_trader_realized_pnl", "USD", { numeric: true,
        note: "Realised profit of the most profitable trader CoinGecko lists." });
      const holding = traders.filter((t) => (num((t as { token_balance?: unknown })?.token_balance) ?? 0) > 0).length;
      b.aggregate(tt, `/data/attributes/traders (count where token_balance > 0, of ${traders.length})`, "top_traders_still_holding", "count", holding,
        "How many of the most profitable traders CoinGecko lists still hold the token.");
    } else b.unavailable(tt, "top_trader_realized_pnl", "USD", "missing", "CoinGecko lists no top traders (it skips older tokens and stablecoins).");
  } else b.refused(tt, "top_trader_realized_pnl", "USD", "Top traders");
}

async function safetyMore(b: PackBuilder, client: CoinGeckoClient, asset: ConfirmedAsset, info: CgResponse): Promise<void> {
  // Fields of the token info response we already have (no extra call).
  const a = "/data/attributes";
  const hp = b.add(info, `${a}/is_honeypot`, "honeypot_flag", "flag", {
    note: "CoinGecko's honeypot check (can holders sell?). Missing means not reported, not safe." });
  if (typeof hp.value === "boolean") hp.value = hp.value ? "yes" : "no";
  b.add(info, `${a}/developer_holding_percentage`, "developer_holding_share", "percent", { numeric: true,
    note: "Share held by the address CoinGecko identifies as the deployer." });
  b.optional(info, `${a}/holders/distribution_percentage/11_20`, "holders_11_20_share", "percent", { numeric: true });
  b.optional(info, `${a}/holders/distribution_percentage/21_40`, "holders_21_40_share", "percent", { numeric: true });
  for (const k of ["pool", "transaction", "creation", "info", "holders"])
    b.optional(info, `${a}/gt_score_details/${k}`, `gt_score_${k}`, "score/100", { numeric: true, note: "Component of GeckoTerminal's score." });
  b.optional(info, `${a}/gt_verified`, "gt_verified", "flag");
  b.optional(info, `${a}/is_nsfw`, "nsfw_flag", "flag");
  if (readPointer(info.body, `${a}/launchpad_details`).coverage === "present") {
    b.optional(info, `${a}/launchpad_details/completed`, "launchpad_graduated", "flag", { note: "Whether the token left its launchpad bonding curve." });
    b.optional(info, `${a}/launchpad_details/graduation_percentage`, "launchpad_graduation", "percent", { numeric: true });
  }

  // Holder count over 7 days: holders leaving is an early warning.
  const hc = await safe(client.holdersChart(asset.mint));
  if (hc.status === 200) {
    const list = arr(attrs((hc.body as { data?: unknown })?.data).token_holders_list);
    seriesChange(b, hc, "/data/attributes/token_holders_list", list, 1, "holder_count_7d", "count", "Holder count over the last week (CoinGecko)");
  } else b.refused(hc, "holder_count_7d_change", "percent", "Holders chart");
}

/**
 * Market pack: aggregate listed-coin figures when CoinGecko lists the mint,
 * otherwise the deepest pool's own price for the confirmed side.
 */
export async function marketPack(client: CoinGeckoClient, asset: ConfirmedAsset): Promise<EvidencePack> {
  const b = new PackBuilder("market", asset);
  const contract = await client.contract(asset.mint);
  const coinId = contract.status === 200 ? (readPointer(contract.body, "/id").value as string | undefined) : undefined;
  if (coinId) {
    b.add(contract, "/id", "coingecko_coin_id", "id", { coinId });
    const m = await client.markets(coinId);
    if (m.status === 200 && Array.isArray(m.body) && m.body.length) {
      const o = { numeric: true, coinId, observedAtPointer: "/0/last_updated" };
      b.add(m, "/0/current_price", "price", "USD", o);
      b.add(m, "/0/market_cap", "market_cap", "USD", { ...o, note: "Reported market cap; may depend on self-reported supply." });
      b.add(m, "/0/total_volume", "volume_24h", "USD", o);
      b.add(m, "/0/price_change_percentage_24h", "price_change_24h", "percent", o);
    } else {
      b.unavailable(m, "price", "USD", denial(m.status), `markets lookup returned HTTP ${m.status}`);
    }
  } else {
    b.unavailable(contract, "coingecko_coin_id", "id", contract.status === 404 ? "not_listed" : denial(contract.status),
      "Not a listed CoinGecko coin; aggregate market cap and listed volume are unavailable. Pool figures below are on-chain only.");
  }
  // Pool-level price for the deepest pool, on the asset's own side (avoids quote-side inversion).
  const pools = await client.tokenPools(asset.mint);
  const deepest = asset.pools[0];
  if (pools.status === 200 && deepest) {
    const loc = locatePool(pools.body, asset.mint, deepest.address);
    if (loc) {
      const hasTokenPrice = readPointer(pools.body, `/data/${loc.index}/attributes/token_price_usd`).coverage === "present";
      const field = hasTokenPrice ? "token_price_usd" : loc.side === "base" ? "base_token_price_usd" : "quote_token_price_usd";
      b.add(pools, `/data/${loc.index}/attributes/${field}`, "pool_price", "USD", {
        numeric: true,
        poolAddress: deepest.address,
        note: `Price in pool ${deepest.name} (${deepest.dex}); asset is the ${loc.side} token.`,
      });
      b.add(pools, `/data/${loc.index}/attributes/price_change_percentage/h24`, "pool_price_change_24h", "percent", {
        numeric: true,
        poolAddress: deepest.address,
      });
    }
  }
  // Appended last so existing evidence IDs (M1 to M7) keep their meaning in recorded briefs.
  if (coinId) supplyAndSector(b, contract, coinId);
  await marketMore(b, client, asset, coinId);
  return b.pack();
}

/** Liquidity pack: the deepest returned pool as a sample, plus the sum over returned pools. */
export async function liquidityPack(client: CoinGeckoClient, asset: ConfirmedAsset): Promise<EvidencePack> {
  const b = new PackBuilder("liquidity", asset);
  const pools = await client.tokenPools(asset.mint);
  if (pools.status !== 200) {
    b.unavailable(pools, "pool_reserve", "USD", denial(pools.status), `pools lookup returned HTTP ${pools.status}`);
    return b.pack();
  }
  const reserves: Observation[] = [];
  for (const [rank, p] of asset.pools.entries()) {
    const loc = locatePool(pools.body, asset.mint, p.address);
    if (!loc) continue;
    const base = `/data/${loc.index}/attributes`;
    const r = b.add(pools, `${base}/reserve_in_usd`, "pool_reserve", "USD", { numeric: true, poolAddress: p.address,
      note: rank === 0
        ? `Most active deep pool: ${p.name} on ${p.dex}, asset on the ${p.side} side. Reserve counts both sides of the pool; a sample, not total liquidity or executable depth.`
        : `${p.name} on ${p.dex}` });
    reserves.push(r);
    if (rank === 0) {
      b.add(pools, `${base}/volume_usd/h24`, "pool_volume_24h", "USD", { numeric: true, poolAddress: p.address });
      b.add(pools, `${base}/transactions/h24/buys`, "pool_buys_24h", "count", { numeric: true, poolAddress: p.address });
      b.add(pools, `${base}/transactions/h24/sells`, "pool_sells_24h", "count", { numeric: true, poolAddress: p.address });
    }
  }
  const valid = reserves.filter((o) => typeof o.value === "number");
  if (valid.length > 1) {
    const sum = valid.reduce((s, o) => s + (o.value as number), 0);
    b.derived("returned_pools_reserve_total", "USD", Math.round(sum * 100) / 100,
      `sum(${valid.map((o) => o.id).join(" + ")})`, valid, "2 decimal places",
      "Sum of whole-pool reserves (both sides) over the pools CoinGecko returned; overstates this token's own liquidity.");
  }
  await liquidityMore(b, client, asset);
  return b.pack();
}

/** Safety pack: authorities and holder distribution, keeping missing distinct from explicit null. */
export async function safetyPack(client: CoinGeckoClient, asset: ConfirmedAsset, opts: { deep?: boolean; mintReader?: MintReader } = {}): Promise<EvidencePack> {
  const b = new PackBuilder("safety", asset);
  const info = await client.tokenInfo(asset.mint);
  if (info.status !== 200) {
    b.unavailable(info, "mint_authority", "address", denial(info.status), `token info returned HTTP ${info.status}`);
    return b.pack();
  }
  const a = "/data/attributes";
  for (const metric of ["mint_authority", "freeze_authority"] as const) {
    b.authority(info, `${a}/${metric}`, metric);
  }
  b.add(info, `${a}/holders/count`, "holder_count", "count", { numeric: true });
  b.add(info, `${a}/holders/distribution_percentage/top_10`, "top10_holder_share", "percent", { numeric: true,
    note: "Share held by the ten largest reported addresses; does not establish beneficial ownership." });
  b.add(info, `${a}/gt_score`, "gt_score", "score/100", { numeric: true, note: "Third-party indicator from GeckoTerminal, not a safety verdict." });
  // Cheap to check, so check it (#58, UC-027 step 5): read both authorities from the mint itself.
  if (opts.mintReader) await b.onChainAuthorities(opts.mintReader);
  if (opts.deep) {
    const th = await client.topHolders(asset.mint);
    if (th.status === 200) {
      b.add(th, "/data/attributes/holders/0/percentage", "largest_holder_share", "percent", { numeric: true,
        note: "Largest reported address; may be a pool, exchange or program account." });
    } else {
      b.unavailable(th, "largest_holder_share", "percent", denial(th.status),
        th.status === 401 || th.status === 403 ? "Top holders need an Analyst plan or above." : `top holders returned HTTP ${th.status}`);
    }
  }
  await safetyMore(b, client, asset, info);
  return b.pack();
}
