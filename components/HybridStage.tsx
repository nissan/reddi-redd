"use client";
/**
 * "Ride the beam" (#126, formerly "Ride + Assemble"): the first part is live, code-driven motion (Ride the beam, riding each hop of
 * this run with its data packet); once the brief reaches the browser, a short flash hands off to the
 * pre-rendered robot assembly, so the run reads as one custom animation. The assembly stage is mounted,
 * hidden and held on its first frame for the whole ride, so the hand-off reveals a picture that is already
 * decoded: no dark moment under the flash.
 */
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AssembleStage } from "./AssembleStage.tsx";
import { HANDOFF_MS, handoffDue } from "../lib/client/assemble.ts";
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
      {!handedOff && ride}
      {/* Shown at full opacity the moment the flash peaks, so the flash fades straight onto the robot. */}
      <motion.div
        className={`hybrid-assemble${handedOff ? "" : " is-held"}`}
        aria-hidden={handedOff ? undefined : true}
        inert={!handedOff}
        initial={false}
        animate={handedOff ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.06 }}
        transition={handedOff ? { opacity: { duration: 0 }, scale: { duration: 0.9, ease: "easeOut" } } : { duration: 0 }}
      >
        <AssembleStage {...props} from="assemble" hold={!handedOff} />
      </motion.div>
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
