"use client";
/**
 * Ride + Assemble (#126): the first part is live, code-driven motion (Ride the beam, riding each hop of
 * this run with its data packet); once the brief reaches the browser, a short flash hands off to the
 * pre-rendered robot assembly, so the run reads as one custom animation. The assembly clips are loaded
 * while the ride plays, so the hand-off does not wait on the network.
 */
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AssembleStage } from "./AssembleStage.tsx";
import { CLIPS, HANDOFF_MS, handoffDue } from "../lib/client/assemble.ts";
import type { FlowState, Hop } from "../lib/client/flow.ts";
import type { Stamped } from "../src/events.ts";

type Props = {
  state: FlowState;
  current: Hop | null;
  animKey: number;
  event: Stamped | null;
  onReadBrief?: (e: React.MouseEvent) => void;
  /** The live ride (FlowScene with ride on), drawn until the hand-off. */
  ride: ReactNode;
};

export function HybridStage({ ride, ...props }: Props) {
  const due = handoffDue(props.state);
  const [handedOff, setHandedOff] = useState(false);
  useEffect(() => {
    if (!due) {
      setHandedOff(false);
      return;
    }
    const t = window.setTimeout(() => setHandedOff(true), HANDOFF_MS);
    return () => window.clearTimeout(t);
  }, [due]);
  return (
    <div className="hybrid" data-phase={handedOff ? "assemble" : "ride"}>
      {handedOff ? (
        <motion.div className="hybrid-assemble" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, ease: "easeOut" }}>
          <AssembleStage {...props} from="assemble" />
        </motion.div>
      ) : (
        ride
      )}
      {/* Warm the assembly clips while the ride plays. */}
      {!handedOff && (
        <div className="hybrid-preload" aria-hidden="true">
          <video src={CLIPS.assemble.src} preload="auto" muted playsInline />
          <video src={CLIPS.hero.src} preload="auto" muted playsInline />
        </div>
      )}
      <AnimatePresence>
        {due && !handedOff && (
          <motion.div
            key="flash"
            className="hybrid-flash"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0, 1] }}
            exit={{ opacity: 0, transition: { duration: 0.6 } }}
            transition={{ duration: HANDOFF_MS / 1000, times: [0, 0.55, 1] }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
