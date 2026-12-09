/**
 * The three answers a brief opens with (#58, UC-027 step 1): is the market real,
 * is there exit liquidity, can someone mint, freeze or dominate the supply.
 *
 * Each status comes from fixed rules over cited observations. No model output is
 * read here, so a specialist cannot talk a brief into "clear" (SC-027-05).
 */
import type { EvidencePack, Observation } from "./evidence/types.ts";
import { readable } from "./format.ts";

export type AnswerStatus = "clear" | "caution" | "unknown";

export interface AnswerPoint {
  text: string;
  /** Observations this point rests on. */
  ids: string[];
  /** True when this point is why the status is not "clear". */
  flag?: boolean;
}

export interface Answer {
  key: "market" | "liquidity" | "safety";
  question: string;
  status: AnswerStatus;
  /** One line: the figures a reader wants first. */
  headline: string;
  points: AnswerPoint[];
}

/** The fixed thresholds. Changing one changes every brief, so they live here, in one place, with tests. */
export const RULES = {
  /** Listed 24h volume (or deepest pool volume when unlisted) below this is a thin market. */
  minVolume24hUsd: 50_000,
  /** A 24h move this large, either way, is worth a second look. */
  maxAbsPriceChange24hPct: 30,
  /** Listed price and deepest-pool price further apart than this disagree. */
  maxListedVsPoolGapPct: 5,
  /** Deepest pool reserve (both sides) below this is thin exit liquidity. */
  minDeepestReserveUsd: 250_000,
  /** Deepest pool 24h volume below this means little is trading there. */
  minPoolVolume24hUsd: 25_000,
  /** Ten largest holders above this share of supply is concentrated. */
  maxTop10Pct: 50,
  /** One address above this share of supply is concentrated. */
  maxLargestHolderPct: 20,
  /** Circulating supply below this share of total is a low float: later unlocks can dilute holders (#80). */
  minCirculatingSharePct: 15,
} as const;

const usd = (n: number) => readable(n, "USD", "total");

function index(packs: EvidencePack[]) {
  const all = packs.flatMap((p) => p.observations);
  /** The first observation of a metric, preferring one with a value. */
  const first = (metric: string): Observation | undefined =>
    all.find((o) => o.metric === metric && o.value !== null) ?? all.find((o) => o.metric === metric);
  const num = (o: Observation | undefined) => (o && typeof o.value === "number" && Number.isFinite(o.value) ? o.value : undefined);
  return { all, first, num };
}

function status(points: AnswerPoint[], known: boolean): AnswerStatus {
  if (points.some((p) => p.flag)) return "caution";
  return known ? "clear" : "unknown";
}

function market(packs: EvidencePack[]): Answer {
  const { first, num } = index(packs);
  const price = first("price");
  const poolPrice = first("pool_price");
  const cap = first("market_cap");
  const vol = first("volume_24h");
  const change = first("price_change_24h") ?? first("pool_price_change_24h");
  const listed = first("coingecko_coin_id");
  const poolVol = first("pool_volume_24h");
  const points: AnswerPoint[] = [];
  const p = num(price) ?? num(poolPrice);
  const priceObs = num(price) !== undefined ? price! : poolPrice;
  const head: string[] = [];
  if (p !== undefined) head.push(`price ${readable(p, "USD", "price")}`);
  if (num(cap) !== undefined) head.push(`market cap ${usd(num(cap)!)}`);
  if (listed && listed.value === null) {
    points.push({ text: "Not a listed CoinGecko coin: no aggregate market cap or listed volume, only on-chain pool figures.", ids: [listed.id], flag: true });
  }
  const v = num(vol) ?? num(poolVol);
  const vObs = num(vol) !== undefined ? vol : poolVol;
  if (v !== undefined && vObs) {
    head.push(`24h volume ${usd(v)}`);
    const where = vObs === vol ? "listed" : "deepest-pool";
    points.push(v < RULES.minVolume24hUsd
      ? { text: `Thin trading: ${where} 24h volume ${usd(v)} is under ${usd(RULES.minVolume24hUsd)}.`, ids: [vObs.id], flag: true }
      : { text: `Trading: ${where} 24h volume ${usd(v)}.`, ids: [vObs.id] });
  }
  const c = num(change);
  if (c !== undefined && change) {
    points.push(Math.abs(c) >= RULES.maxAbsPriceChange24hPct
      ? { text: `Price moved ${readable(c, "percent")} in 24 hours, beyond ±${RULES.maxAbsPriceChange24hPct}%.`, ids: [change.id], flag: true }
      : { text: `Price moved ${readable(c, "percent")} in 24 hours.`, ids: [change.id] });
  }
  const lp = num(price);
  const pp = num(poolPrice);
  if (lp !== undefined && pp !== undefined && lp > 0 && price && poolPrice) {
    const gap = (Math.abs(pp - lp) / lp) * 100;
    points.push(gap > RULES.maxListedVsPoolGapPct
      ? { text: `Listed and pool prices disagree by ${readable(gap, "percent")} (${readable(lp, "USD", "price")} vs ${readable(pp, "USD", "price")}).`, ids: [price.id, poolPrice.id], flag: true }
      : { text: `Listed and deepest-pool prices agree within ${readable(gap, "percent")}.`, ids: [price.id, poolPrice.id] });
  }
  const cats = first("coingecko_categories");
  if (cats && typeof cats.value === "string" && cats.value) {
    points.push({ text: `CoinGecko files it under: ${cats.value.split("; ").join(", ")}.`, ids: [cats.id] });
  }
  if (p === undefined && priceObs) points.push({ text: `No price: ${priceObs.coverage.replace(/_/g, " ")}.`, ids: [priceObs.id] });
  const known = p !== undefined && v !== undefined;
  return { key: "market", question: "Is the market real?", status: status(points, known), headline: head.join(" · ") || "No market figures returned", points };
}

function liquidity(packs: EvidencePack[]): Answer {
  const { first, num, all } = index(packs);
  const reserve = all.find((o) => o.metric === "pool_reserve");
  const vol = first("pool_volume_24h");
  const total = first("returned_pools_reserve_total");
  const pools = all.filter((o) => o.metric === "pool_reserve" && typeof o.value === "number").length;
  const points: AnswerPoint[] = [];
  const head: string[] = [];
  const r = num(reserve);
  if (r !== undefined && reserve) {
    head.push(`deepest pool ${usd(r)}`);
    points.push(r < RULES.minDeepestReserveUsd
      ? { text: `Thin exit: the deepest pool holds ${usd(r)} across both sides, under ${usd(RULES.minDeepestReserveUsd)}.`, ids: [reserve.id], flag: true }
      : { text: `The deepest pool holds ${usd(r)} across both sides; a sample, not executable depth.`, ids: [reserve.id] });
  } else if (reserve) {
    points.push({ text: `No pool reserve: ${reserve.coverage.replace(/_/g, " ")}.`, ids: [reserve.id] });
  }
  const v = num(vol);
  if (v !== undefined && vol) {
    head.push(`24h pool volume ${usd(v)}`);
    points.push(v < RULES.minPoolVolume24hUsd
      ? { text: `Little trades there: 24h pool volume ${usd(v)} is under ${usd(RULES.minPoolVolume24hUsd)}.`, ids: [vol.id], flag: true }
      : { text: `24h pool volume ${usd(v)}.`, ids: [vol.id] });
  }
  if (num(total) !== undefined && total) {
    head.push(`${pools} pools`);
    points.push({ text: `All ${pools} returned pools hold ${usd(num(total)!)} together, which overstates this token's own side.`, ids: [total.id] });
  }
  return { key: "liquidity", question: "Is there exit liquidity?", status: status(points, r !== undefined), headline: head.join(" · ") || "No pools returned", points };
}

function safety(packs: EvidencePack[]): Answer {
  const { first, num } = index(packs);
  const points: AnswerPoint[] = [];
  const head: string[] = [];
  let known = true;
  for (const [metric, verb] of [["mint_authority", "mint new supply"], ["freeze_authority", "freeze holders' tokens"]] as const) {
    const o = first(metric);
    const onChain = first(`onchain_${metric}`);
    const facts = [o, onChain].filter((x): x is Observation => Boolean(x));
    const set = facts.find((x) => typeof x.value === "string" && x.value !== "none");
    const none = facts.find((x) => x.value === "none");
    const label = metric === "mint_authority" ? "Mint" : "Freeze";
    if (set) {
      points.push({ text: `${label} authority is set: someone can ${verb}.`, ids: facts.map((x) => x.id), flag: true });
      head.push(`${label.toLowerCase()} authority set`);
    } else if (none) {
      points.push({ text: `No ${label.toLowerCase()} authority: nobody can ${verb}.`, ids: facts.map((x) => x.id) });
      head.push(`no ${label.toLowerCase()} authority`);
    } else {
      known = false;
      points.push({ text: `${label} authority unknown (${o ? o.coverage.replace(/_/g, " ") : "not checked"}).`, ids: facts.map((x) => x.id) });
      head.push(`${label.toLowerCase()} authority unknown`);
    }
  }
  const top10 = first("top10_holder_share");
  const t = num(top10);
  if (t !== undefined && top10) {
    head.push(`top 10 hold ${readable(t, "percent")}`);
    points.push(t > RULES.maxTop10Pct
      ? { text: `Concentrated: the ten largest addresses hold ${readable(t, "percent")}, over ${RULES.maxTop10Pct}%.`, ids: [top10.id], flag: true }
      : { text: `The ten largest addresses hold ${readable(t, "percent")}.`, ids: [top10.id] });
  }
  const largest = first("largest_holder_share");
  const l = num(largest);
  if (l !== undefined && largest) {
    points.push(l > RULES.maxLargestHolderPct
      ? { text: `One address holds ${readable(l, "percent")}, over ${RULES.maxLargestHolderPct}% (it may be a pool or exchange).`, ids: [largest.id], flag: true }
      : { text: `The largest address holds ${readable(l, "percent")}.`, ids: [largest.id] });
  }
  const circ = first("circulating_share");
  const cs = num(circ);
  if (cs !== undefined && circ) {
    head.push(`${readable(cs, "percent")} circulating`);
    points.push(cs < RULES.minCirculatingSharePct
      ? { text: `Low float: only ${readable(cs, "percent")} of total supply circulates, under ${RULES.minCirculatingSharePct}%. CoinGecko gives no unlock schedule, so when the rest can reach the market is unknown.`, ids: [circ.id], flag: true }
      : { text: `${readable(cs, "percent")} of total supply circulates. CoinGecko gives no unlock schedule.`, ids: [circ.id] });
  }
  const holders = first("holder_count");
  if (num(holders) !== undefined && holders) points.push({ text: `${readable(num(holders)!, "count")} holders reported.`, ids: [holders.id] });
  return { key: "safety", question: "Can someone mint, freeze or dominate supply?", status: status(points, known && t !== undefined), headline: head.join(" · "), points };
}

/** The three answers, in reading order. */
export function answers(packs: EvidencePack[]): Answer[] {
  return [market(packs), liquidity(packs), safety(packs)];
}
