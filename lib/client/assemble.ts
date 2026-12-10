/**
 * Assemble (#106, video version): a pre-rendered robot video plays behind an overlay that is
 * drawn from this run's own stored events. The video never changes per run; which clip plays,
 * and every name, figure, payment and receipt on top of it, comes from the folded run state.
 * Pure, so the mapping is tested without a browser.
 */
import type { FlowState, NodeState } from "./flow.ts";

export type Part = "market" | "liquidity" | "safety" | "composer";
export type Dock = "home" | "powering" | "docked" | "out";

export const PARTS: Part[] = ["market", "liquidity", "safety", "composer"];

/** Which body part each specialist becomes in the video. */
export const PART_LABEL: Record<Part, string> = { market: "right arm", liquidity: "left arm", safety: "legs", composer: "crest" };

export function dockState(status: NodeState["status"]): Dock {
  switch (status) {
    case "busy":
      return "powering";
    case "done":
    case "caught":
      return "docked";
    case "failed":
      return "out";
    default:
      return "home";
  }
}

/** How many parts have docked, and whether the brief has been delivered (the robot is "complete"). */
export function assembly(s: FlowState): { docked: Part[]; out: Part[]; complete: boolean } {
  const docked = PARTS.filter((p) => dockState(s.nodes[p].status) === "docked");
  const out = PARTS.filter((p) => dockState(s.nodes[p].status) === "out");
  return { docked, out, complete: Boolean(s.delivered) };
}

/**
 * The clip for this moment of the run:
 * - core: the bare torso idles while the Researcher gathers evidence and specialists work;
 * - assemble: every hired specialist has answered (or failed), so the parts fly in, once;
 * - hero: the brief reached the browser, so the finished robot powers up and holds its last frame.
 */
export type Clip = "core" | "assemble" | "hero";

export function clipFor(s: FlowState): Clip {
  if (s.delivered) return "hero";
  if (s.finished) return "assemble";
  // The plan says who will be hired; without one, go by who has been hired so far.
  const planned = s.asks ? PARTS.filter((p) => s.asks?.[p]) : PARTS.filter((p) => s.nodes[p].status !== "idle");
  const answered = planned.every((p) => s.nodes[p].status !== "idle" && s.nodes[p].status !== "busy");
  if (planned.length > 0 && answered && planned.some((p) => dockState(s.nodes[p].status) === "docked")) return "assemble";
  return "core";
}

export const ORDER: readonly Clip[] = ["core", "assemble", "hero"];

/**
 * The clip to show next, given what is showing: never goes backwards, never skips the assembly,
 * and lets the assembly finish before the hero shot (a fast replay can reach delivery first).
 */
export function nextClip(showing: Clip, want: Clip, showingEnded: boolean): Clip {
  const at = ORDER.indexOf(showing);
  const to = ORDER.indexOf(want);
  if (to <= at) return showing;
  if (showing === "assemble" && !showingEnded) return showing;
  return ORDER[at + 1] as Clip;
}

/**
 * Video files, rendered once and served from public/ (no audio track; the music is separate and opt-in, see soundtrack.ts).
 * core: rtwin1 Wan 2.2 image-to-video, ping-pong looped. assemble: Runway Seedance 2.5, first frame = bare
 * core, last frame = assembled robot. hero: Runway Gen-4.5 from the assembled robot. Two broken steps are
 * bridged with Seedance first-and-last-frame clips (#120): assembly at 6.5 s, hero push-in at 0.8 s. The
 * assembly bridge keeps the pink and teal shoulder pieces on: they slide down and become the forearms.
 */
export const CLIPS: Record<Clip, { src: string; poster: string; loop: boolean }> = {
  core: { src: "/video/assemble/core.mp4", poster: "/video/assemble/core.jpg", loop: true },
  assemble: { src: "/video/assemble/assemble.mp4", poster: "/video/assemble/assemble.jpg", loop: false },
  hero: { src: "/video/assemble/hero.mp4", poster: "/video/assemble/hero.jpg", loop: false },
};

/**
 * "Ride + Assemble" (#126): ride the beams live, then hand off to the pre-rendered assembly once
 * the brief has reached the browser. HANDOFF_MS lets the ride camera settle on the browser first.
 */
export const HANDOFF_MS = 1200;

/** True once the run has delivered its brief to the browser: the ride part is over. */
export function handoffDue(s: FlowState): boolean {
  return Boolean(s.delivered) || s.nodes.browser.status === "done";
}
