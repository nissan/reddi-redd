"use client";
import type { Stamped } from "../src/events.ts";
import { deliveredSentence, hop, specialistFailed } from "../lib/client/flow.ts";
import { motion } from "motion/react";

const EXPLORER = (sig: string, cluster: string) => `https://explorer.solana.com/tx/${sig}${cluster}`;

export function describe(e: Stamped): string {
  if (e.type === "brief.delivered") return deliveredSentence(e);
  const h = hop(e);
  if (h) return h.label;
  switch (e.type) {
    case "run.started":
      if (e.kind === "stock") return `stock comparison started (${e.mode === "live" ? "live data, no payment" : "synthetic"}) for "${e.query}"`;
      return `run started (${e.mode === "live" ? "paid devnet" : "synthetic"}) for "${e.query}"`;
    case "asset.confirmed":
      return `confirmed ${e.name} (${e.symbol})`;
    case "plan.quoted":
      return `quote ${e.quoteUsdc} USDC for ${e.steps.map((s) => s.role).join(", ")}`;
    case "findings.checked":
      return specialistFailed(e) ? `${e.role}: no usable findings (${e.reasons.join("; ")})` : `${e.role}: ${e.passed} finding(s) passed the claim checker${e.withheld ? `, checker caught ${e.withheld} (${e.reasons.join("; ")})` : ""}`;
    case "crosscheck.done":
      return `Researcher cross-checked ${e.role} figures against ${e.sources.join(", ") || "no reachable source"}: ${e.aligned} aligned${e.drift ? `, ${e.drift} drift` : ""}${e.conflict ? `, ${e.conflict} conflict` : ""}, ${e.unverified} unverified`;
    case "keys.traced":
      return `Researcher traced ${e.controls} control key path(s) over Solana RPC: ${e.exposedKeys} Ed25519 wallet key(s) behind this token's own controls; fewest to forge ${e.minForged}`;
    case "summary.checked":
      return e.status === "ok" ? "composer summary passed the check" : `composer summary withheld: ${e.reasons.join("; ")}`;
    case "wrappers.compared":
      return `${e.name}: ${e.wrappers.length} Solana wrapper(s) compared, ${e.passed} passed the claim checker${e.withheld ? `, ${e.withheld} withheld (${e.reasons.join("; ")})` : ""}${e.closest ? `; closest ${e.closest}` : ""}`;
    case "run.finished":
      return e.ok ? (Number(e.totalChargedUsdc) === 0 ? "brief ready, nothing charged" : `brief ready, charged ${e.totalChargedUsdc} USDC`) : `run failed: ${e.error ?? "unknown"}`;
    default:
      return (e as Stamped).type;
  }
}

export function EventList({ events, shown, cluster, onPick }: { events: Stamped[]; shown: number; cluster: string; onPick: (i: number) => void }) {
  const t0 = events[0] ? Date.parse(events[0].at) : 0;
  return (
    <ol className="events">
      {events.slice(0, shown).map((e, i) => {
        const h = hop(e);
        const sig = e.type === "budget.opened" || e.type === "budget.closed" ? e.signature : undefined;
        return (
          <motion.li
            key={e.seq}
            layout="position"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className={`ev tone-${h?.tone ?? (e.type === "run.finished" && !e.ok ? "fail" : e.type === "findings.checked" && e.withheld ? (specialistFailed(e) ? "fail" : "caught") : e.type === "wrappers.compared" && e.withheld ? "caught" : "info")} ${i === shown - 1 ? "ev-current" : ""}`} onClick={() => onPick(i + 1)}>
            <span className="ev-time">+{((Date.parse(e.at) - t0) / 1000).toFixed(2)}s</span>
            <span className="ev-text">{describe(e)}</span>
            {sig && (
              <a href={EXPLORER(sig, cluster)} target="_blank" rel="noreferrer" onClick={(x) => x.stopPropagation()}>
                explorer
              </a>
            )}
          </motion.li>
        );
      })}
    </ol>
  );
}
