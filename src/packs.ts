import { addressFromId, num, resources, type CgResponse, type CoinGeckoClient } from "./evidence/coingecko.ts";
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
  return b.pack();
}
