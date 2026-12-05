import { checkFindings, checkSummary, type CheckedFinding, type Finding } from "./claims.ts";
import type { CoinGeckoClient } from "./evidence/coingecko.ts";
import type { ConfirmedAsset, EvidencePack } from "./evidence/types.ts";
import { liquidityPack, marketPack, safetyPack } from "./packs.ts";
import { plan as makePlan } from "./planner.ts";
import { liquidityFindings, marketFindings, safetyFindings } from "./specialists/fixture.ts";
import type { Brief } from "./brief.ts";
import type { Rates } from "./tariff.ts";

export interface Specialists {
  market(p: EvidencePack): Promise<Finding[]>;
  liquidity(p: EvidencePack): Promise<Finding[]>;
  safety(p: EvidencePack): Promise<Finding[]>;
  /** Optional: writes the brief's summary from the findings that passed the checker. */
  composer?(input: ComposerInput): Promise<ComposerOutput>;
}

/** What the composer sees: the asset, the planner's decisions and only the passed findings. */
export interface ComposerInput {
  asset: ConfirmedAsset;
  decisions: string[];
  sections: Array<{ role: string; findings: Finding[] }>;
}

/** A summary to check, or a note saying why there is none. */
export type ComposerOutput = { summary: string; openQuestions: string[] } | { unavailable: string };

export const fixtureSpecialists: Specialists = {
  market: async (p) => marketFindings(p),
  liquidity: async (p) => liquidityFindings(p),
  safety: async (p) => safetyFindings(p),
};

/**
 * Orchestrator: CoinGecko fetching stays here (not in providers), so each specialist
 * sees only its evidence pack and every claim can be checked against it.
 */
export async function runBrief(
  client: CoinGeckoClient,
  asset: ConfirmedAsset,
  opts: { rates: Rates; budgetMicro: number; specialists?: Specialists },
): Promise<Brief> {
  const specialists = opts.specialists ?? fixtureSpecialists;
  const baseline = await safetyPack(client, asset);
  const plan = makePlan(asset, baseline, opts.rates, opts.budgetMicro);
  const deep = plan.steps.some((s) => s.role === "safety_deep");
  const [market, liquidity, safety] = await Promise.all([
    marketPack(client, asset),
    liquidityPack(client, asset),
    deep ? safetyPack(client, asset, { deep: true }) : Promise.resolve(baseline),
  ]);
  const packs = [market, liquidity, safety];
  const check = (f: Finding[]): CheckedFinding[] => checkFindings(f, packs, asset.mint);
  const sections = [
    { role: "market", findings: check(await specialists.market(market)) },
    { role: "liquidity", findings: check(await specialists.liquidity(liquidity)) },
    { role: "safety", findings: check(await specialists.safety(safety)) },
  ];
  let summary: Brief["summary"];
  if (specialists.composer) {
    const passed = sections.map((s) => ({ role: s.role, findings: s.findings.filter((f) => f.status === "ok").map(({ text, claims }) => ({ text, claims })) }));
    // A failed composer call must not cost the researcher the checked findings.
    const out = await specialists.composer({ asset, decisions: plan.decisions, sections: passed }).catch(
      (e: unknown) => ({ unavailable: `composer call failed (${e instanceof Error ? e.message : String(e)})` }),
    );
    summary = "unavailable" in out
      ? { status: "withheld", text: "", openQuestions: [], reasons: [out.unavailable] }
      : checkSummary({ text: out.summary, openQuestions: out.openQuestions }, sections.flatMap((s) => s.findings));
  }
  const synthetic = packs.some((p) => p.observations.some((o) => o.source.synthetic));
  return { asset, plan, sections, packs, synthetic, ...(summary ? { summary } : {}) };
}
