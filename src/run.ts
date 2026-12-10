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
import { confidenceOf, crossCheck, tally } from "./verify/crosscheck.ts";
import type { IndependentSources } from "./verify/sources.ts";
import { POST_QUANTUM_ROLE, splitPostQuantum } from "./postQuantum.ts";
import { placeKeyExposure, traceKeyExposure, type KeyExposure } from "./verify/keys.ts";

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
  sections: Array<{ role: string; findings: Array<Finding & { confidence?: string }> }>;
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
  opts: {
    rates: Rates;
    budgetMicro: number;
    specialists?: Specialists;
    events?: EventSink;
    mintReader?: MintReader;
    /** Free sources independent of CoinGecko (#99). Absent: no cross-check, and the brief is as before. */
    sources?: IndependentSources;
  },
): Promise<Brief> {
  const emit: EventSink = opts.events ?? (() => {});
  // Fixture specialists answer locally; announce them as hops so the flow view still draws them.
  const specialists = opts.specialists ?? announced(fixtureSpecialists, emit);
  const baseline = await safetyPack(client, asset, { mintReader: opts.mintReader });
  const plan = makePlan(asset, baseline, opts.rates, opts.budgetMicro);
  emit({ type: "plan.quoted", steps: plan.steps.map((s) => ({ role: s.role, reason: s.reason })), quoteUsdc: usdc(plan.quoteMicro), decisions: plan.decisions });
  const deep = plan.steps.some((s) => s.role === "safety_deep");
  // Control keys and post-quantum exposure (#111): free Solana RPC reads, traced while the packs build.
  // Without an RPC source (no `chain`), the brief is as before.
  const tracing = opts.sources?.chain ? traceKeyExposure(asset, opts.sources, undefined, client).then((exp) => {
    emit({ type: "keys.traced", controls: exp.controls.length, exposedKeys: exp.exposedKeys.length, minForged: exp.minForged === null ? "not determined" : String(exp.minForged) });
    return exp;
  }).catch(() => undefined) : undefined; // the trace never fails a brief
  const [market, liquidity, safety] = await Promise.all([
    marketPack(client, asset),
    liquidityPack(client, asset),
    deep ? safetyPack(client, asset, { deep: true, mintReader: opts.mintReader }) : Promise.resolve(baseline),
  ]);
  // Verification layer (#99): recompute each pack's figures from independent sources before the
  // specialists see it, so they can cite the agreement and the Researcher can weigh their findings.
  const checked = await Promise.all([market, liquidity, safety].map(async (p) => {
    if (!opts.sources) return { pack: p, checks: undefined };
    const started = Date.now();
    const r = await crossCheck(p, asset, opts.sources);
    const used = [...new Set(r.checks.flatMap((k) => k.source.split(" × ")).filter((x) => x !== "none"))];
    emit({ type: "crosscheck.done", role: p.role, sources: used, ...tally(r.checks), ms: Date.now() - started });
    return r;
  }));
  const packs = checked.map((c) => c.pack);
  // Appended after the cross-check's observations, so every earlier evidence ID keeps its meaning.
  let keyExposure: Omit<KeyExposure, "observations"> | undefined;
  const traced = tracing ? await tracing : undefined;
  if (traced) {
    const { observations: _placed, ...rest } = placeKeyExposure(traced, packs[2]!);
    keyExposure = rest;
  }
  const check = (f: Finding[]): CheckedFinding[] => checkFindings(f, packs, asset.mint);
  const section = async (role: "market" | "liquidity" | "safety", i: number) => {
    const crossChecks = checked[i]!.checks;
    const findings = check(await specialists[role](packs[i]!)).map((f) => {
      const confidence = crossChecks ? confidenceOf(f, crossChecks, packs[i]!.observations) : undefined;
      return confidence ? { ...f, confidence } : f;
    });
    const withheld = findings.filter((f) => f.status !== "ok");
    const failed = findings.some((f) => f.failure);
    emit({ type: "findings.checked", role, passed: findings.length - withheld.length, withheld: withheld.length, reasons: withheld.flatMap((f) => f.reasons), ...(failed ? { failed } : {}) });
    return { role, findings, ...(crossChecks ? { crossCheck: crossChecks } : {}), ...(role === "safety" && keyExposure ? { keyExposure } : {}) };
  };
  const marketSection = await section("market", 0);
  const liquiditySection = await section("liquidity", 1);
  const safetySection = await section("safety", 2);
  // Issue #142: post-quantum exposure is its own headed section of every Safety report. The Safety
  // specialist's key-exposure findings move under it; when it wrote none that passed, the Researcher's
  // own rule-based finding from the same evidence fills it, and an untraced run says "not determined".
  const pq = splitPostQuantum(safetySection.findings, packs[2]!, Boolean(keyExposure), check);
  const sections: Brief["sections"] = [
    marketSection,
    liquiditySection,
    { ...safetySection, findings: pq.safety },
    { role: POST_QUANTUM_ROLE, findings: pq.postQuantum },
  ];
  let summary: Brief["summary"];
  let composerFailed = false;
  if (specialists.composer) {
    // The composer sees each passed finding's confidence, so it can say which figures an independent source disputes.
    const passed = sections.map((s) => ({ role: s.role, findings: s.findings.filter((f) => f.status === "ok").map(({ text, claims, confidence }) => ({ text, claims, ...(confidence ? { confidence: confidence.level } : {}) })) }));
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
