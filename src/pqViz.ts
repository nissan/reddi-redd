/**
 * Post-quantum exposure visuals (#146, REDD-057): the pure model behind the key map, the
 * "signatures to forge" tiles and the timeline. Every figure comes from the stored trace;
 * shapes only count (pips) or place (timeline), and the cited number is always printed as text.
 */
import type { KeyExposureView } from "./view.ts";

export type ForgeValue = number | "none" | null;

/** At most this many pips are drawn; the rest is "+n". */
export const PIP_CAP = 10;

/** One pip per required signature, capped. `none` and unknown draw no pips. */
export function pips(n: ForgeValue, cap = PIP_CAP): { shown: number; more: number } {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return { shown: 0, more: 0 };
  const whole = Math.floor(n);
  return { shown: Math.min(whole, cap), more: Math.max(0, whole - cap) };
}

/** The text every pip row carries: the exact number, or why there is none. */
export function forgeLabel(n: ForgeValue): string {
  return n === null ? "not determined" : n === "none" ? "no Ed25519 path" : `${n} signature${n === 1 ? "" : "s"}`;
}

/** How a control's link is drawn: live (signatures reach it), cut (renounced or no Ed25519 path), unknown. */
export function linkState(n: ForgeValue): "live" | "cut" | "unknown" {
  return n === null ? "unknown" : n === "none" ? "cut" : "live";
}

export interface Tile { key: string; label: string; value: ForgeValue; text: string; id?: string; note: string }

export function tiles(v: KeyExposureView): Tile[] {
  return [
    { key: "token", label: "To use one of this token's own controls", value: v.minForgedN, text: forgeLabel(v.minForgedN) + (v.partial && typeof v.minForgedN === "number" ? " (upper bound)" : ""), id: v.ids.minForged, note: "fewest Ed25519 signatures" },
    { key: "keys", label: "Ed25519 wallet keys behind those controls", value: v.exposedKeys, text: `${v.exposedKeys} key${v.exposedKeys === 1 ? "" : "s"}`, id: v.ids.exposed, note: "each address is its public key, already on-chain" },
    { key: "programs", label: "To upgrade a program it depends on", value: v.minForgedProgramsN, text: forgeLabel(v.minForgedProgramsN), note: "systemic: shared by every account on the program" },
  ];
}

export interface Milestone { date: string; label: string; kind: "network" | "issuer" | "run"; url?: string; pos: number }

/**
 * The timeline: network milestones, the issuer's plan if any, and the run date, in date order.
 * `pos` places each on a 0..100 time axis (layout only; the date is printed as text).
 */
export function timeline(v: KeyExposureView): Milestone[] {
  const items: Omit<Milestone, "pos">[] = v.milestones.map((m) => ({ date: m.date, label: m.label, kind: "network" as const, url: v.network.url }));
  if (v.teamPlan) items.push({ date: v.teamPlan.published, label: `${v.teamPlan.team}: ${v.teamPlan.status === "published" ? "plan published" : "comment, no plan"}`, kind: "issuer", url: v.teamPlan.url });
  if (v.asOf) items.push({ date: v.asOf, label: "This report's evidence", kind: "run" });
  const valid = items.filter((m) => !Number.isNaN(Date.parse(m.date)));
  valid.sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || (a.kind === "run" ? 1 : 0) - (b.kind === "run" ? 1 : 0));
  if (!valid.length) return [];
  const t0 = Date.parse(valid[0]!.date);
  const span = Math.max(1, Date.parse(valid.at(-1)!.date) - t0);
  return valid.map((m) => ({ ...m, pos: Math.round(((Date.parse(m.date) - t0) / span) * 1000) / 10 }));
}

/** "31 Mar 2027" from "2027-03-31", without the reader's time zone moving the day. */
export function dayLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}
