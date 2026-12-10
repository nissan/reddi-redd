/**
 * Tokenized stock evidence pack (issues #27, #28).
 *
 * One CoinGecko RWA (for example a stock) can exist as several Solana tokens from
 * different issuers. This pack compares every Solana wrapper on price gap to a
 * reference, liquidity and issuer controls read from the mint account, and labels
 * the US market session so after-hours drift is not mistaken for a real move.
 */
import { num, type CgResponse, type CoinGeckoClient } from "../evidence/coingecko.ts";
import type { Coverage, EvidencePack, Observation, ObservationValue, Source } from "../evidence/types.ts";
import { readPointer } from "../packs.ts";
import { sanitizeUpstreamText } from "../claims.ts";
import { issuerControls, type IssuerControls, type MintAccount, type MintReader } from "./mint.ts";
import { nyseSession, type Session } from "./session.ts";

/** Same shape as an EvidencePack; "equity" is not a hired specialist role, so it is kept separate. */
export type EquityPack = Omit<EvidencePack, "role"> & { role: "equity" };

export interface Wrapper {
  mint: string;
  symbol: string;
  name: string;
  issuer: string | null;
  priceUsd: number | null;
  /** Price per share after the scaled UI multiplier (equals priceUsd when the multiplier is 1). */
  perShareUsd: number | null;
  reserveUsd: number | null;
  gapBps: number | null;
  gapToCheapestBps: number | null;
  driftSinceCloseBps: number | null;
  liquidityRank: number | null;
  /** True when the reserve is below the thin-liquidity floor: the price is one small pool's last trade. */
  thin: boolean;
  controls: IssuerControls;
  observationIds: string[];
}

export interface Reference {
  kind: "underlying" | "tokenized_aggregate";
  priceUsd: number;
  observationId: string;
  label: string;
}

export interface EquityResult {
  rwaId: string;
  name: string;
  symbol: string;
  assetType: string | null;
  pack: EquityPack;
  wrappers: Wrapper[];
  reference: Reference | null;
  session: Session | null;
  closeReference: { priceUsd: number; at: string; observationId: string } | null;
  /** Chains other than Solana where CoinGecko lists this RWA (for the no-Solana case). */
  otherChains: string[];
  /** Warnings the brief must show above the price table. */
  warnings: string[];
  synthetic: boolean;
}

export interface EquityOptions {
  /** Drift, in basis points, that triggers a warning while the market is closed (issue #28). */
  driftThresholdBps?: number;
  /** Below this total reserve (USD) a wrapper's price is flagged as unreliable and never recommended. */
  thinReserveUsd?: number;
}

const SOLANA_KEYS = new Set(["solana"]);

function denial(status: number): Coverage {
  if (status === 401 || status === 403) return "unavailable_plan";
  if (status === 404) return "missing";
  return "denied";
}

class Builder {
  readonly observations: Observation[] = [];
  constructor(private readonly rwaId: string) {}

  private next(): string {
    return `E${this.observations.length + 1}`;
  }

  private push(o: Omit<Observation, "id" | "chain" | "rwaId">): Observation {
    const obs: Observation = { id: this.next(), chain: "solana", rwaId: this.rwaId, ...o };
    this.observations.push(obs);
    return obs;
  }

  cg(res: CgResponse, pointer: string, metric: string, unit: string, opts: { mint?: string; numeric?: boolean; note?: string; observedAtPointer?: string } = {}): Observation {
    const read = readPointer(res.body, pointer);
    let value: ObservationValue = null;
    let coverage = read.coverage;
    if (read.coverage === "present") {
      if (opts.numeric) {
        value = num(read.value);
        if (value === null) coverage = "missing";
      } else if (typeof read.value === "string" || typeof read.value === "number" || typeof read.value === "boolean") {
        value = read.value;
      } else {
        value = JSON.stringify(read.value);
      }
    }
    if (res.status !== 200) {
      coverage = denial(res.status);
      value = null;
    }
    const observedAt = opts.observedAtPointer ? readPointer(res.body, opts.observedAtPointer).value : undefined;
    return this.push({
      mint: opts.mint ?? `rwa:${this.rwaId}`,
      metric,
      unit,
      value,
      coverage,
      source: cgSource(res, pointer),
      ...(typeof observedAt === "string" ? { observedAt } : {}),
      ...(opts.note ? { note: opts.note } : {}),
    });
  }

  mintFact(acct: MintAccount, pointer: string, metric: string, unit: string, value: ObservationValue, coverage: Coverage, note?: string): Observation {
    return this.push({
      mint: acct.mint,
      metric,
      unit,
      value,
      coverage,
      source: {
        endpoint: "solana-rpc getAccountInfo",
        query: { account: acct.mint, encoding: "jsonParsed", rpc: acct.rpc },
        pointer,
        retrievedAt: acct.retrievedAt,
        snapshotDigest: acct.digest,
        synthetic: acct.synthetic,
      },
      ...(note ? { note } : {}),
    });
  }

  derived(mint: string, metric: string, unit: string, value: number, formula: string, inputs: Observation[], rounding: string, note?: string): Observation {
    return this.push({
      mint,
      metric,
      unit,
      value,
      coverage: "present",
      // A derived figure is computed here, not bought: keep the input's provenance but not its payment.
      source: (({ payment: _p, ...rest }) => ({ ...rest, pointer: "(derived)" }))(inputs[0]!.source),
      derivation: { formula, inputs: inputs.map((o) => o.id), rounding },
      ...(note ? { note } : {}),
    });
  }
}

function cgSource(res: CgResponse, pointer: string): Source {
  return {
    endpoint: res.path,
    query: res.query,
    pointer,
    retrievedAt: res.retrievedAt,
    snapshotDigest: res.digest,
    synthetic: res.synthetic,
    ...((res as { payment?: Source["payment"] }).payment ? { payment: (res as { payment?: Source["payment"] }).payment } : {}),
  };
}

const esc = (k: string) => k.replace(/~/g, "~0").replace(/\//g, "~1");
const bps = (a: number, b: number) => Math.round((a / b - 1) * 10_000);

/** Find the row for an RWA id in /derivatives/underlyings, whatever the envelope. */
function underlyingRow(body: unknown, rwaId: string): { pointer: string } | undefined {
  const tries: Array<[unknown, string]> = [
    [body, ""],
    [(body as { data?: unknown })?.data, "/data"],
    [(body as { underlyings?: unknown })?.underlyings, "/underlyings"],
  ];
  for (const [arr, prefix] of tries) {
    if (!Array.isArray(arr)) continue;
    const i = arr.findIndex((r) => (r as { id?: string })?.id === rwaId);
    if (i >= 0) return { pointer: `${prefix}/${i}` };
  }
  return undefined;
}

export async function equityPack(client: CoinGeckoClient, mints: MintReader, rwaId: string, opts: EquityOptions = {}): Promise<EquityResult> {
  const threshold = opts.driftThresholdBps ?? 100;
  const thin = opts.thinReserveUsd ?? 10_000;
  const b = new Builder(rwaId);
  const warnings: string[] = [];
  const result = (extra: Partial<EquityResult>): EquityResult => {
    const pack: EquityPack = { role: "equity", mint: `rwa:${rwaId}`, observations: b.observations };
    return {
      rwaId,
      name: rwaId,
      symbol: "",
      assetType: null,
      pack,
      wrappers: [],
      reference: null,
      session: null,
      closeReference: null,
      otherChains: [],
      warnings,
      synthetic: b.observations.some((o) => o.source.synthetic),
      ...extra,
    };
  };

  // 1. The RWA and its tokens across issuers and chains.
  const rwa = await client.rwa(rwaId);
  if (rwa.status !== 200) {
    b.cg(rwa, "/id", "rwa_id", "id");
    warnings.push(`CoinGecko RWA lookup for "${rwaId}" returned HTTP ${rwa.status}; no wrapper was compared.`);
    return result({});
  }
  const body = rwa.body as { name?: string; symbol?: string; asset_type?: string; tokens?: Array<Record<string, unknown>> };
  const tokens = Array.isArray(body.tokens) ? body.tokens : [];
  const solana: Array<{ index: number; mint: string; platformKey: string }> = [];
  const otherChains = new Set<string>();
  tokens.forEach((t, index) => {
    const platforms = (t.platforms ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(platforms)) {
      if (SOLANA_KEYS.has(k) && typeof v === "string" && v.trim()) solana.push({ index, mint: v.trim(), platformKey: k });
      else if (typeof v === "string" && v.trim()) otherChains.add(k);
    }
  });
  const meta = { name: body.name ?? rwaId, symbol: (body.symbol ?? "").toUpperCase(), assetType: body.asset_type ?? null, otherChains: [...otherChains].sort() };
  if (!solana.length) {
    b.cg(rwa, "/tokens", "solana_wrappers", "count", { note: "CoinGecko lists no Solana address for this RWA." });
    warnings.push(`CoinGecko lists no Solana token for ${meta.name}.${meta.otherChains.length ? ` It exists on: ${meta.otherChains.join(", ")}.` : ""} No specialist should be charged.`);
    return result(meta);
  }

  const aggregate = b.cg(rwa, "/tokenized_market_data/current_price", "tokenized_aggregate_price", "USD", {
    numeric: true,
    observedAtPointer: "/tokenized_market_data/last_updated",
    note: "Aggregated onchain tokenized price across all wrappers and chains, not the share price.",
  });

  // 2. Reference price for the underlying share.
  const und = await client.underlyings(rwaId);
  let reference: Reference | null = null;
  const row = und.status === 200 ? underlyingRow(und.body, rwaId) : undefined;
  if (row) {
    const o = b.cg(und, `${row.pointer}/current_price`, "underlying_price", "USD", { numeric: true, note: "CoinGecko derivatives underlying price for this RWA." });
    if (typeof o.value === "number" && o.value > 0) reference = { kind: "underlying", priceUsd: o.value, observationId: o.id, label: "underlying price (CoinGecko derivatives)" };
  } else {
    const o = b.cg(und, "/", "underlying_price", "USD", {
      note: und.status === 200 ? "CoinGecko has no derivatives underlying price for this RWA." : `Underlying lookup returned HTTP ${und.status}.`,
    });
    o.value = null;
    if (o.coverage === "present") o.coverage = "missing";
  }
  if (!reference && typeof aggregate.value === "number" && aggregate.value > 0) {
    reference = { kind: "tokenized_aggregate", priceUsd: aggregate.value, observationId: aggregate.id, label: "aggregated tokenized price (not the share price)" };
    warnings.push("No underlying share price was available, so gaps are measured against CoinGecko's aggregated tokenized price, not the real share price.");
  }

  // 3. Onchain price and liquidity for every Solana mint in one call.
  const mintList = solana.map((s) => s.mint);
  const prices = await client.onchainTokenPrices(mintList);
  const wrappers: Wrapper[] = [];
  for (const s of solana) {
    const ids: string[] = [];
    const tp = `/tokens/${s.index}`;
    const sym = readPointer(rwa.body, `${tp}/symbol`).value;
    const nm = readPointer(rwa.body, `${tp}/name`).value;
    const issuerObs = b.cg(rwa, `${tp}/issuer_details/name`, "issuer", "name", { mint: s.mint });
    ids.push(issuerObs.id);
    const price = b.cg(prices, `/data/attributes/token_prices/${esc(s.mint)}`, "onchain_price", "USD", { mint: s.mint, numeric: true,
      note: "GeckoTerminal onchain price for this Solana mint." });
    const reserve = b.cg(prices, `/data/attributes/total_reserve_in_usd/${esc(s.mint)}`, "total_reserve", "USD", { mint: s.mint, numeric: true,
      note: "Total reserve across this mint's pools, both sides counted; not executable depth." });
    ids.push(price.id, reserve.id);

    // 4. Issuer controls from the mint account on Solana.
    const acct = await mints.read(s.mint);
    const c = issuerControls(acct);
    const ext = "/result/value/data/parsed/info/extensions";
    if (!c.parsed) {
      ids.push(b.mintFact(acct, "/result/value", "mint_account", "account", null, "missing", "Mint account not found or not parsed.").id);
    } else {
      ids.push(b.mintFact(acct, "/result/value/owner", "token_program", "program", c.program, "present").id);
      ids.push(b.mintFact(acct, "/result/value/data/parsed/info/mintAuthority", "mint_authority", "authority", c.mintAuthority ?? "none", c.mintAuthority === null ? "null" : "present",
        "An issuer of a tokenized stock normally keeps mint authority to issue against new deposits.").id);
      ids.push(b.mintFact(acct, "/result/value/data/parsed/info/freezeAuthority", "freeze_authority", "authority", c.freezeAuthority ?? "none", c.freezeAuthority === null ? "null" : "present").id);
      if (c.permanentDelegate !== undefined)
        ids.push(b.mintFact(acct, `${ext}/permanentDelegate`, "permanent_delegate", "authority", c.permanentDelegate ?? "none", "present",
          "Can move or burn tokens from any holder, typically to enforce a court order. Expected for a regulated issuer; a risk if the issuer is unknown.").id);
      if (c.pausable) {
        ids.push(b.mintFact(acct, `${ext}/pausableConfig/paused`, "paused", "flag", c.pausable.paused, "present",
          "When paused, no transfers or trades in this token settle.").id);
        if (c.pausable.paused) warnings.push(`${String(sym ?? s.mint)} is PAUSED by its issuer: transfers and trades cannot settle.`);
      }
      if (c.scaledUi) {
        ids.push(b.mintFact(acct, `${ext}/scaledUiAmountConfig/multiplier`, "scaled_ui_multiplier", "ratio", c.scaledUi.multiplier, "present",
          "Corporate-action multiplier (splits, dividends). Wallets show raw amount times this value.").id);
        if (c.scaledUi.newMultiplier !== undefined)
          warnings.push(`${String(sym ?? s.mint)} has a scheduled multiplier change to ${c.scaledUi.newMultiplier}${c.scaledUi.effectiveAt ? ` at ${c.scaledUi.effectiveAt}` : ""}.`);
      }
      if (c.transferHook)
        ids.push(b.mintFact(acct, `${ext}/transferHook/programId`, "transfer_hook", "program", c.transferHook.programId ?? "none", "present",
          c.transferHook.programId ? "Every transfer runs this program; it can block transfers." : "Hook configured but no program set (inactive).").id);
    }

    let perShare: number | null = typeof price.value === "number" ? price.value : null;
    const m = c.scaledUi?.multiplier ?? 1;
    if (perShare !== null && m !== 1) {
      const multObs = b.observations.find((o) => o.mint === s.mint && o.metric === "scaled_ui_multiplier")!;
      const d = b.derived(s.mint, "per_share_price", "USD", Math.round((perShare / m) * 1e6) / 1e6, `${price.id} / ${multObs.id}`, [price, multObs], "6 decimal places",
        "Assumes the onchain price is per raw token; check against the issuer's per-share figure.");
      ids.push(d.id);
      perShare = d.value as number;
      warnings.push(`${String(sym ?? s.mint)} has a scaled UI multiplier of ${m}; its gap uses the per-share price.`);
    }

    wrappers.push({
      mint: s.mint,
      symbol: c.metadata?.symbol ?? (typeof sym === "string" ? sym.toUpperCase() : ""),
      name: typeof nm === "string" ? nm : "",
      issuer: typeof issuerObs.value === "string" ? issuerObs.value : null,
      priceUsd: typeof price.value === "number" ? price.value : null,
      perShareUsd: perShare,
      reserveUsd: typeof reserve.value === "number" ? reserve.value : null,
      gapBps: null,
      gapToCheapestBps: null,
      driftSinceCloseBps: null,
      liquidityRank: null,
      thin: typeof reserve.value === "number" && reserve.value < thin,
      controls: c,
      observationIds: ids,
    });
  }

  for (const w of wrappers)
    if (w.thin && w.priceUsd !== null)
      warnings.push(`${w.symbol || w.mint} has only $${Math.round(w.reserveUsd!).toLocaleString("en-US")} of reserve; its price is unreliable and it is excluded from the cheapest-wrapper comparison.`);

  // 5. Derived comparisons.
  const priceObs = (w: Wrapper) =>
    b.observations.find((o) => o.mint === w.mint && o.metric === (w.perShareUsd !== w.priceUsd ? "per_share_price" : "onchain_price"))!;
  if (reference) {
    const refObs = b.observations.find((o) => o.id === reference!.observationId)!;
    for (const w of wrappers) {
      if (w.perShareUsd === null) continue;
      const p = priceObs(w);
      const d = b.derived(w.mint, "gap_to_reference", "bps", bps(w.perShareUsd, reference.priceUsd), `(${p.id} / ${refObs.id} - 1) * 10000`, [p, refObs], "nearest basis point",
        `Against the ${reference.label}.`);
      w.gapBps = d.value as number;
      w.observationIds.push(d.id);
    }
  }
  const priced = wrappers.filter((w) => w.perShareUsd !== null && !w.thin);
  if (priced.length > 1) {
    const cheapest = priced.reduce((a, w) => (w.perShareUsd! < a.perShareUsd! ? w : a));
    const cObs = priceObs(cheapest);
    for (const w of priced) {
      const p = priceObs(w);
      const d = b.derived(w.mint, "gap_to_cheapest_wrapper", "bps", bps(w.perShareUsd!, cheapest.perShareUsd!), `(${p.id} / ${cObs.id} - 1) * 10000`, [p, cObs], "nearest basis point");
      w.gapToCheapestBps = d.value as number;
      w.observationIds.push(d.id);
    }
  }
  [...wrappers]
    .filter((w) => w.reserveUsd !== null)
    .sort((a, c) => c.reserveUsd! - a.reserveUsd!)
    .forEach((w, i) => (w.liquidityRank = i + 1));

  // 6. Session and after-hours drift (issue #28).
  const at = new Date(prices.retrievedAt);
  const session = nyseSession(at);
  let closeReference: EquityResult["closeReference"] = null;
  if (session.state !== "open") {
    const chart = await client.rwaChart(rwaId);
    // Live /rwas/{id}/market_chart keys the series "tokenized_prices" (captured 5 Dec 2026).
    const chartBody = chart.body as { prices?: unknown; tokenized_prices?: unknown };
    const seriesKey = Array.isArray(chartBody?.tokenized_prices) ? "tokenized_prices" : "prices";
    const series = chartBody?.[seriesKey];
    const closeMs = Date.parse(session.lastClose);
    let idx = -1;
    if (chart.status === 200 && Array.isArray(series)) {
      for (let i = 0; i < series.length; i++) {
        const pt = series[i] as [number, number];
        if (Array.isArray(pt) && pt[0] <= closeMs) idx = i;
      }
    }
    const closeObs = idx >= 0
      ? b.cg(chart, `/${seriesKey}/${idx}/1`, "price_at_last_close", "USD", { numeric: true,
          note: `Aggregated tokenized price at the chart point nearest before the last NYSE close (${session.lastClose}).` })
      : b.cg(chart, `/${seriesKey}`, "price_at_last_close", "USD", { note: chart.status === 200 ? "No chart point before the last close." : `Chart returned HTTP ${chart.status}.` });
    if (idx < 0) {
      closeObs.value = null;
      if (closeObs.coverage === "present") closeObs.coverage = "missing";
    } else {
      closeObs.observedAt = new Date((series as Array<[number, number]>)[idx]![0]).toISOString();
    }
    if (typeof closeObs.value === "number" && closeObs.value > 0) {
      closeReference = { priceUsd: closeObs.value, at: closeObs.observedAt ?? session.lastClose, observationId: closeObs.id };
      for (const w of wrappers) {
        if (w.perShareUsd === null) continue;
        const p = priceObs(w);
        const d = b.derived(w.mint, "drift_since_close", "bps", bps(w.perShareUsd, closeObs.value), `(${p.id} / ${closeObs.id} - 1) * 10000`, [p, closeObs], "nearest basis point",
          `Market ${session.label}; the share has not traded since ${session.lastClose}.`);
        w.driftSinceCloseBps = d.value as number;
        w.observationIds.push(d.id);
        if (Math.abs(w.driftSinceCloseBps) > threshold)
          warnings.push(`${w.symbol || w.mint} has moved ${w.driftSinceCloseBps > 0 ? "+" : ""}${w.driftSinceCloseBps} bps since the last close while the market is ${session.label}. This is onchain drift, not a share price move.`);
      }
    }
  }

  // 7. Where the stock's tokens trade, and how large each wrapper's issuer is (issue #113).
  //    Appended last so earlier evidence IDs keep their meaning.
  const failed = (): CgResponse => ({ status: 0, body: null, retrievedAt: new Date().toISOString(), digest: "0".repeat(64), synthetic: false, path: "(transport error)", query: {} });
  const tk = await client.rwaTickers(rwaId).catch(failed);
  if (tk.status === 200) {
    const tickers = Array.isArray((tk.body as { tickers?: unknown })?.tickers) ? ((tk.body as { tickers: unknown[] }).tickers) : [];
    const vol = (t: unknown) => num((t as { converted_volume?: { usd?: unknown } })?.converted_volume?.usd) ?? 0;
    const venues = new Set(tickers.map((t) => (t as { market?: { identifier?: unknown } })?.market?.identifier).filter((x) => typeof x === "string"));
    const o = b.cg(tk, "/tickers (distinct market.identifier, first page by volume)", "rwa_ticker_venues", "count", {
      note: "Distinct venues trading this RWA's tokens, centralised and decentralised, on CoinGecko's first page of tickers." });
    o.value = venues.size;
    o.coverage = "present";
    if (tickers.length) {
      const i = tickers.reduce<number>((best, t, j) => (vol(t) > vol(tickers[best]) ? j : best), 0);
      const v = b.cg(tk, `/tickers/${i}/market/name`, "rwa_top_venue", "name", { note: "Busiest venue for this RWA's tokens." });
      if (typeof v.value === "string") v.value = sanitizeUpstreamText(v.value).text;
      b.cg(tk, `/tickers/${i}/converted_volume/usd`, "rwa_top_venue_volume_24h", "USD", { numeric: true });
    }
  } else b.cg(tk, "/tickers", "rwa_ticker_venues", "count", { note: "RWA tickers were not available." });
  const issuerIds = new Map<string, string[]>();
  for (const s of solana) {
    const id = readPointer(rwa.body, `/tokens/${s.index}/issuer_details/id`).value;
    if (typeof id === "string" && id.trim()) issuerIds.set(id, [...(issuerIds.get(id) ?? []), s.mint]);
  }
  for (const [id, mintsOf] of issuerIds) {
    const is = await client.rwaIssuer(id).catch(failed);
    for (const mint of mintsOf) {
      const w = wrappers.find((x) => x.mint === mint);
      const cap = b.cg(is, "/market_cap", "issuer_market_cap", "USD", { mint, numeric: true,
        note: "Market cap across all of this issuer's tokens, all chains; a sense of the issuer's scale, not a guarantee." });
      const v24 = b.cg(is, "/volume_24h", "issuer_volume_24h", "USD", { mint, numeric: true });
      w?.observationIds.push(cap.id, v24.id);
    }
  }

  return result({ ...meta, wrappers, reference, session, closeReference });
}
