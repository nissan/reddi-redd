/**
 * Post-quantum exposure as its own headed section of every Safety report (#142, REDD-055).
 * The Safety specialist's findings that cite the control-key and post-quantum evidence (#111)
 * move under their own heading; nothing is duplicated. If none of them passed the claim
 * checker, the Researcher fills the section from the same evidence with deterministic, cited
 * findings, so it is never empty. Without a trace it says "not determined", never "none".
 */
import { citedIds, type CheckedFinding, type Finding } from "./claims.ts";
import type { EvidencePack } from "./evidence/types.ts";
import { keyExposureFindings } from "./specialists/fixture.ts";

export const POST_QUANTUM_ROLE = "post-quantum";
export const POST_QUANTUM_TITLE = "Post-quantum exposure";
/** The framing every rendering of the section carries (#111): an indicator, never a prediction. */
export const POST_QUANTUM_FRAMING =
  "An exposure indicator: what a broken Ed25519 signature scheme would reach for this token, its issuer's plan and the network's. Not a prediction, and nothing here is called quantum-safe.";
export const NOT_TRACED = "The control keys were not traced on this run (no Solana RPC source), so this token's post-quantum exposure is not determined, not absent.";
export const TRACE_EMPTY = "The control-key trace gave no usable reading on this run, so this token's post-quantum exposure is not determined, not absent.";

/** The untraced finding, citing CoinGecko's own authority readings so a reader can see what was known. */
export function notTraced(pack: EvidencePack, lead = NOT_TRACED): Finding {
  const ids = ["mint_authority", "freeze_authority"].flatMap((m) => pack.observations.filter((o) => o.metric === m).map((o) => o.id));
  const cite = ids.length ? ` CoinGecko's authority readings [${ids.join("], [")}] stay under Safety: they say whether a control is set, not who signs for it.` : "";
  return { text: `${lead}${cite}`, claims: [] };
}
/** The #111 evidence: control keys, post-quantum indicators, the issuer's plan, CoinGecko News/Insights. */
const METRIC = /^(control_|pq_|multisig_threshold$|team_pq_plan$|team_channels$|cg_pq_)/;

export function isPostQuantum(f: Finding, metricOf: (id: string) => string | undefined): boolean {
  if (f.failure) return false;
  const ids = new Set([...f.claims.map((c) => c.observationId), ...citedIds(f.text)]);
  return [...ids].some((id) => METRIC.test(metricOf(id) ?? ""));
}

/**
 * Split Safety's checked findings into Safety and Post-quantum exposure.
 * `traced` is whether the key trace's observations are in the Safety pack.
 */
export function splitPostQuantum(
  safety: CheckedFinding[],
  pack: EvidencePack,
  traced: boolean,
  check: (f: Finding[]) => CheckedFinding[],
): { safety: CheckedFinding[]; postQuantum: CheckedFinding[] } {
  const metric = new Map(pack.observations.map((o) => [o.id, o.metric]));
  const metricOf = (id: string) => metric.get(id);
  const moved = safety.filter((f) => isPostQuantum(f, metricOf));
  const rest = safety.filter((f) => !moved.includes(f));
  if (!traced) return { safety: rest, postQuantum: [...moved, ...check([notTraced(pack)])] };
  if (moved.some((f) => f.status === "ok")) return { safety: rest, postQuantum: moved };
  const filled = check(keyExposureFindings(pack));
  return { safety: rest, postQuantum: [...moved, ...(filled.length ? filled : check([notTraced(pack, TRACE_EMPTY)]))] };
}
