import { checkFindings, checkSummary, type CheckedFinding, type Finding } from "./claims.ts";
import type { CoinGeckoClient } from "./evidence/coingecko.ts";
import type { ConfirmedAsset, EvidencePack } from "./evidence/types.ts";
import { liquidityPack, marketPack, safetyPack } from "./packs.ts";
import { plan as makePlan } from "./planner.ts";
import { liquidityFindings, marketFindings, safetyFindings } from "./specialists/fixture.ts";
import type { Brief } from "./brief.ts";
import type { MintReader } from "./equity/mint.ts";
import type { Rates } from "./tariff.ts";
import { redact, usdc, type AgentRole, type EventSink } from "./events.ts";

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
  opts: { rates: Rates; budgetMicro: number; specialists?: Specialists; events?: EventSink; mintReader?: MintReader },
): Promise<Brief> {
  const emit: EventSink = opts.events ?? (() => {});
  // Fixture specialists answer locally; announce them as hops so the flow view still draws them.
  const specialists = opts.specialists ?? announced(fixtureSpecialists, emit);
  const baseline = await safetyPack(client, asset, { mintReader: opts.mintReader });
  const plan = makePlan(asset, baseline, opts.rates, opts.budgetMicro);
  emit({ type: "plan.quoted", steps: plan.steps.map((s) => ({ role: s.role, reason: s.reason })), quoteUsdc: usdc(plan.quoteMicro), decisions: plan.decisions });
  const deep = plan.steps.some((s) => s.role === "safety_deep");
  const [market, liquidity, safety] = await Promise.all([
    marketPack(client, asset),
    liquidityPack(client, asset),
    deep ? safetyPack(client, asset, { deep: true, mintReader: opts.mintReader }) : Promise.resolve(baseline),
  ]);
  const packs = [market, liquidity, safety];
  const check = (f: Finding[]): CheckedFinding[] => checkFindings(f, packs, asset.mint);
  const section = async (role: "market" | "liquidity" | "safety", pack: EvidencePack) => {
    const findings = check(await specialists[role](pack));
    const withheld = findings.filter((f) => f.status !== "ok");
    const failed = findings.some((f) => f.failure);
    emit({ type: "findings.checked", role, passed: findings.length - withheld.length, withheld: withheld.length, reasons: withheld.flatMap((f) => f.reasons), ...(failed ? { failed } : {}) });
    return { role, findings };
  };
  const sections = [await section("market", market), await section("liquidity", liquidity), await section("safety", safety)];
  let summary: Brief["summary"];
  let composerFailed = false;
  if (specialists.composer) {
    const passed = sections.map((s) => ({ role: s.role, findings: s.findings.filter((f) => f.status === "ok").map(({ text, claims }) => ({ text, claims })) }));
    // A failed composer call must not cost the researcher the checked findings.
    const out = await specialists.composer({ asset, decisions: plan.decisions, sections: passed }).catch(
      (e: unknown) => ({ unavailable: `composer call failed (${redact(e instanceof Error ? e.message : String(e))})` }),
    );
    composerFailed = "unavailable" in out;
    summary = "unavailable" in out
      ? { status: "withheld", text: "", openQuestions: [], reasons: [out.unavailable] }
      : checkSummary({ text: out.summary, openQuestions: out.openQuestions }, sections.flatMap((s) => s.findings), packs);
  }
  if (summary) emit({ type: "summary.checked", status: summary.status === "ok" ? "ok" : "withheld", reasons: summary.reasons, ...(composerFailed ? { failed: true } : {}) });
  const synthetic = packs.some((p) => p.observations.some((o) => o.source.synthetic));
  return { asset, plan, sections, packs, synthetic, ...(summary ? { summary } : {}) };
}

/** Wrap local specialists so each answer is announced like a hop: no charge, no receipt, no token meter. */
function announced(base: Specialists, emit: EventSink): Specialists {
  const wrap = (role: AgentRole, fn: (p: EvidencePack) => Promise<Finding[]>) => async (p: EvidencePack) => {
    const started = Date.now();
    emit({ type: "specialist.request", role, provider: "local-fixture" });
    const out = await fn(p);
    emit({
      type: "specialist.response", role, provider: "local-fixture", status: 200, ms: Date.now() - started,
      inputTokens: 0, outputTokens: 0, costUsdc: "0", receiptVerified: false,
    });
    return out;
  };
  return { ...base, market: wrap("market", base.market), liquidity: wrap("liquidity", base.liquidity), safety: wrap("safety", base.safety) };
}
