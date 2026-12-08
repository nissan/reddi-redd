/**
 * The tokenized stock comparison as a web run (issue #57). No specialist is hired and
 * nothing is paid: the Researcher reads CoinGecko's RWA data and each wrapper's mint
 * account on Solana, checks every figure it shows with the same claim checker the paid
 * brief uses, and emits events the flow view animates.
 */
import { checkFindings, type CheckedFinding, type Finding } from "../claims.ts";
import type { CoinGeckoClient } from "../evidence/coingecko.ts";
import type { EvidencePack } from "../evidence/types.ts";
import type { EventSink, WrapperRow } from "../events.ts";
import type { MintReader } from "./mint.ts";
import { equityPack, type EquityResult, type Wrapper } from "./pack.ts";
import { closestWrapper, controlsLine, NO_PRICE, renderEquity } from "./render.ts";

/** Wraps a mint reader so each read shows as a hop to Solana. */
export function watchMints(reader: MintReader, emit: EventSink): MintReader {
  return {
    async read(mint) {
      const t0 = Date.now();
      const acct = await reader.read(mint);
      const value = (acct.body as { result?: { value?: unknown } } | null)?.result?.value;
      emit({ type: "mint.read", mint, found: Boolean(value), ms: Date.now() - t0 });
      return acct;
    },
  };
}

const metricId = (r: EquityResult, w: Wrapper, metric: string) => r.pack.observations.find((o) => o.mint === w.mint && o.metric === metric)?.id;

/**
 * One finding per wrapper, stating the figures the view shows, each bound to its
 * observation. An unpriced wrapper states only that it has no price.
 */
export function wrapperFindings(r: EquityResult): Finding[] {
  return r.wrappers.map((w) => {
    const name = w.symbol || w.mint;
    if (w.perShareUsd === null) return { text: `${name}: ${NO_PRICE}.`, claims: [] };
    const priceId = metricId(r, w, w.perShareUsd !== w.priceUsd ? "per_share_price" : "onchain_price")!;
    const claims = [{ observationId: priceId, value: w.perShareUsd, unit: "USD" }];
    let text = `${name}: price ${w.perShareUsd} USD [${priceId}]`;
    const gapId = metricId(r, w, "gap_to_reference");
    if (w.gapBps !== null && gapId) {
      claims.push({ observationId: gapId, value: w.gapBps, unit: "bps" });
      text += `, gap ${w.gapBps} bps [${gapId}]`;
    }
    const resId = metricId(r, w, "total_reserve");
    if (w.reserveUsd !== null && resId) {
      claims.push({ observationId: resId, value: w.reserveUsd, unit: "USD" });
      text += `, reserve ${w.reserveUsd} USD [${resId}]`;
    }
    return { text: `${text}.`, claims };
  });
}

export function wrapperRows(r: EquityResult, checked: CheckedFinding[]): WrapperRow[] {
  return r.wrappers.map((w, i) => {
    const ok = checked[i]?.status === "ok";
    return {
      symbol: w.symbol || w.mint,
      mint: w.mint,
      issuer: w.issuer,
      // A figure the checker withheld is not shown.
      priceUsd: ok ? w.perShareUsd : null,
      gapBps: ok ? w.gapBps : null,
      reserveUsd: ok ? w.reserveUsd : null,
      rank: w.liquidityRank,
      thin: w.thin,
      paused: Boolean(w.controls.pausable?.paused),
      controls: controlsLine(w),
      evidence: w.observationIds,
    };
  });
}

export interface StockRun {
  result: EquityResult;
  markdown: string;
  checked: CheckedFinding[];
}

/** Build the comparison, check it, emit wrappers.compared, and return the brief. */
export async function runStockComparison(client: CoinGeckoClient, reader: MintReader, rwaId: string, emit: EventSink): Promise<StockRun> {
  const result = await equityPack(client, watchMints(reader, emit), rwaId);
  // Each wrapper's figures must cite observations about that wrapper's own mint.
  const pack = result.pack as unknown as EvidencePack;
  const checked = wrapperFindings(result).map((f, i) => checkFindings([f], [pack], result.wrappers[i]!.mint)[0]!);
  const withheld = checked.filter((c) => c.status === "withheld");
  const closest = closestWrapper(result.wrappers.filter((_, i) => checked[i]?.status === "ok"));
  emit({
    type: "wrappers.compared",
    rwaId,
    name: result.name,
    symbol: result.symbol,
    wrappers: wrapperRows(result, checked),
    closest: closest ? closest.symbol || closest.mint : null,
    passed: checked.length - withheld.length,
    withheld: withheld.length,
    reasons: withheld.flatMap((c) => c.reasons).slice(0, 6),
  });
  let markdown = renderEquity(result);
  if (withheld.length) markdown += `\n> ${withheld.length} wrapper figure line(s) failed the claim check and are not shown in the run view: ${withheld.flatMap((c) => c.reasons).join("; ")}\n`;
  return { result, markdown, checked };
}
