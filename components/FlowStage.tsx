"use client";
/**
 * Picks the flow view: the 3D scene where WebGL is available and the reader has
 * not asked for reduced motion, otherwise the 2D SVG. Both draw the same state.
 */
import { Component, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import type { FlowState, Hop } from "../lib/client/flow.ts";
import { FlowView } from "./FlowView.tsx";

type Props = { state: FlowState; current: Hop | null; animKey: number };

// three.js only runs in the browser; the 2D view stands in while it loads.
const FlowScene = dynamic(() => import("./FlowScene.tsx"), { ssr: false, loading: () => null });

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** If the 3D scene throws (a lost GL context, a driver bug), fall back to 2D for this page. */
class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function FlowStage(props: Props) {
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<"pending" | "3d" | "2d">("pending");
  const [forced2d, setForced2d] = useState(false);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    // Phones get the portrait 2D layout by default; the 3D scene is too small to read there.
    const mq = window.matchMedia("(max-width: 640px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    setMode(webglAvailable() ? "3d" : "2d");
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [forced3d, setForced3d] = useState(false);
  const flat = <FlowView {...props} compact={narrow} />;
  const use3d = mode === "3d" && !reduced && (narrow ? forced3d : !forced2d);
  return (
    <div className="flow-stage">
      {use3d ? (
        <Fallback fallback={flat}>
          <FlowScene {...props} />
        </Fallback>
      ) : (
        flat
      )}
      <div className="flow-legend" aria-label="Who the agents are">
        <div><span className="legend-dot ours" /> <strong>Researcher: our agent.</strong> It runs the CoinGecko workflow and checks every figure in the brief.</div>
        <div><span className="legend-dot rap" /> <strong>Specialists: hired through the Reddi Agent Protocol</strong> for each run. Any of them can be swapped for a better agent without changing the Researcher&apos;s workflow.</div>
      </div>
      {mode === "3d" && !reduced && (
        <button className="view-toggle" onClick={() => (narrow ? setForced3d((v) => !v) : setForced2d((v) => !v))} aria-pressed={use3d}>
          {use3d ? "2D view" : "3D view"}
        </button>
      )}
    </div>
  );
}
