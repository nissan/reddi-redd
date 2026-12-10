import type { ConfirmedAsset, EvidencePack, Role } from "./evidence/types.ts";
import { chargeMicro, type Rates } from "./tariff.ts";

export type Step = { role: Role | "safety_deep" | "composer"; reason: string; inputTokens: number; outputTokens: number };

export interface Plan {
  mint: string;
  steps: Step[];
  quoteMicro: number;
  /** Decisions the planner made from the evidence, shown to the researcher. */
  decisions: string[];
}

/**
 * Token estimates per role; the RAP meter charges actual tokens, so these only size the quote.
 * Sized from paid devnet runs on 5-6 Dec 2026: the free devnet models reason before answering,
 * so output dominates (market ~3.3k, liquidity ~2.7k, safety 6.4k-8k, composer ~1k).
 */
const ESTIMATE: Record<Step["role"], [number, number]> = {
  // Issue #113 roughly tripled the market pack and doubled the others; inputs sized to match
  // (about 90 tokens per observation). Outputs unchanged until a paid run measures them.
  market: [3000, 3500],
  liquidity: [2500, 3000],
  safety: [1800, 6500],
  safety_deep: [500, 1500],
  composer: [1000, 1200],
};

function step(role: Step["role"], reason: string): Step {
  const [i, o] = ESTIMATE[role];
  return { role, reason, inputTokens: i, outputTokens: o };
}

function val(pack: EvidencePack | undefined, metric: string) {
  return pack?.observations.find((o) => o.metric === metric);
}

/**
 * Plan the hires. The one adaptive decision (visible autonomy): when the safety baseline
 * shows a live mint or freeze authority, or the top ten addresses hold more than half,
 * add a deep Safety pass if the Budget can pay for it; otherwise say why it was skipped.
 */
export function plan(asset: ConfirmedAsset, safetyBaseline: EvidencePack, rates: Rates, budgetMicro: number): Plan {
  const steps = [step("market", "price and volume"), step("liquidity", "pool depth sample"), step("safety", "authorities and holders")];
  const decisions: string[] = [];
  const mintAuth = val(safetyBaseline, "mint_authority");
  const freezeAuth = val(safetyBaseline, "freeze_authority");
  const top10 = val(safetyBaseline, "top10_holder_share");
  const triggers: string[] = [];
  const live = (o: typeof mintAuth) => o?.coverage === "present" && o.value !== "none";
  if (live(mintAuth)) triggers.push(`mint authority is live [${mintAuth!.id}]`);
  if (live(freezeAuth)) triggers.push(`freeze authority is live [${freezeAuth!.id}]`);
  if (typeof top10?.value === "number" && top10.value > 50) triggers.push(`top ten addresses hold ${top10.value}% [${top10.id}]`);
  // Issue #113: CoinGecko's honeypot flag, already in the token info the baseline reads.
  const honeypot = val(safetyBaseline, "honeypot_flag");
  if (honeypot?.value === "yes") triggers.push(`CoinGecko flags the token as a honeypot [${honeypot.id}]`);
  const unknowns = [mintAuth, freezeAuth].filter((o) => o && o.coverage === "missing").map((o) => o!.metric);
  if (unknowns.length) decisions.push(`Source does not report ${unknowns.join(" or ")}; treated as unknown, not as safe.`);
  const base = [...steps, step("composer", "compose and check the brief")];
  const cost = (s: Step[]) => s.reduce((t, x) => t + chargeMicro(rates, x.inputTokens, x.outputTokens), 0);
  if (triggers.length) {
    const withDeep = [...steps, step("safety_deep", triggers.join("; ")), step("composer", "compose and check the brief")];
    if (cost(withDeep) <= budgetMicro) {
      decisions.push(`Added a deep Safety pass because ${triggers.join("; ")}.`);
      return { mint: asset.mint, steps: withDeep, quoteMicro: cost(withDeep), decisions };
    }
    decisions.push(`Deep Safety pass skipped: the Budget cannot cover it (${triggers.join("; ")}).`);
  } else {
    decisions.push("No deep Safety pass: no live authority and no concentration trigger in the baseline.");
  }
  return { mint: asset.mint, steps: base, quoteMicro: cost(base), decisions };
}
