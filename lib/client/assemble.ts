/**
 * Assemble (#106): which robot part each agent is, and whether it has docked. Pure, so the
 * scene only ever docks a part that a stored event earned: a specialist docks when its
 * answer came back (done, or caught by the checker), never when it failed or was not hired.
 */
import type { FlowState, NodeState } from "./flow.ts";

export type Part = "market" | "liquidity" | "safety" | "composer";
export type Dock = "home" | "powering" | "docked" | "out";

export const PARTS: Part[] = ["market", "liquidity", "safety", "composer"];

/** How much bigger the robot is drawn than the flow scene's hub, and how far it stands forward. */
export const ROBOT_SCALE = 1.3;
export const ROBOT_Z = 0.5;

/** Where each part locks onto the robot (relative to the torso at the origin), and how big it becomes. */
export const SLOTS: Record<Part, { pos: [number, number, number]; scale: number; label: string }> = {
  composer: { pos: [0, 1.28, 0], scale: 1.15, label: "crest" },
  market: { pos: [0.98, 0.02, 0], scale: 1.55, label: "right arm" },
  liquidity: { pos: [-0.98, 0.02, 0], scale: 1.55, label: "left arm" },
  safety: { pos: [0, -1.02, 0.05], scale: 1.75, label: "legs" },
};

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

/** The owner-supplied track for the Assemble view (#106); the sound toggle stays hidden until it exists. */
export const ASSEMBLE_TRACK = "/audio/assemble.mp3";
