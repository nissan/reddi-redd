"use client";
/**
 * Picks the flow view: the 3D scene where WebGL is available and the reader has
 * not asked for reduced motion, otherwise the 2D SVG. Both draw the same state.
 * "Ride the beam" (#102) is the 3D scene with a first-person camera on each hop's beam;
 * it is never the default. "Assemble" (#106) is a pre-rendered robot video with this run's own
 * events drawn over it (no WebGL needed); it can play an optional track, off until the reader turns it on.
 */
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import type { FlowState, Hop } from "../lib/client/flow.ts";
import { FlowView } from "./FlowView.tsx";
import { AssembleStage } from "./AssembleStage.tsx";
import type { Stamped } from "../src/events.ts";
import { ASSEMBLE_TRACK } from "../lib/client/assemble.ts";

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

type View = "2d" | "3d" | "ride" | "assemble";

const LABEL: Record<View, string> = { "2d": "2D", "3d": "3D", ride: "Ride the beam", assemble: "Assemble" };

/** The Assemble track: hidden unless the file exists, silent until the reader presses it. */
function SoundToggle({ on }: { on: boolean }) {
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    let live = true;
    fetch(ASSEMBLE_TRACK, { method: "HEAD" })
      .then((r) => live && setAvailable(r.ok))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!on && audio.current) {
      audio.current.pause();
      setPlaying(false);
    }
  }, [on]);
  useEffect(() => () => audio.current?.pause(), []);
  if (!available || !on) return null;
  const toggle = () => {
    if (!audio.current) {
      audio.current = new Audio(ASSEMBLE_TRACK);
      audio.current.loop = true;
      audio.current.volume = 0.55;
    }
    if (playing) {
      audio.current.pause();
      setPlaying(false);
    } else {
      audio.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };
  return (
    <button type="button" className="sound-toggle" onClick={toggle} aria-pressed={playing} aria-label={playing ? "Stop the music" : "Play the music"}>
      {playing ? "♪ Sound on" : "♪ Sound off"}
    </button>
  );
}

export function FlowStage({ onRideChange, onReadBrief, event, ...props }: Props & { event?: Stamped | null; onRideChange?: (riding: boolean) => void; onReadBrief?: (e: React.MouseEvent) => void }) {
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<"pending" | "3d" | "2d">("pending");
  const [narrow, setNarrow] = useState(false);
  // null = the default for this screen: 3D on wide screens, 2D on phones.
  const [picked, setPicked] = useState<View | null>(null);
  useEffect(() => {
    // Phones get the portrait 2D layout by default; the 3D scene is too small to read there.
    const mq = window.matchMedia("(max-width: 640px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    setMode(webglAvailable() ? "3d" : "2d");
    return () => mq.removeEventListener("change", sync);
  }, []);
  const flat = <FlowView {...props} compact={narrow} />;
  // Reduced motion or no WebGL: the 2D view only, and no 3D or ride option (#102 SC-043-04).
  const canMove = mode === "3d" && !reduced;
  const view: View = !canMove ? "2d" : picked ?? (narrow ? "2d" : "3d");
  const riding = view === "ride";
  const assembling = view === "assemble";
  // Both story views pace the replay so each hop can be watched, and replay a finished run.
  const paced = riding || assembling;
  useEffect(() => {
    onRideChange?.(paced);
  }, [paced, onRideChange]);
  const pick = (v: View) => setPicked(v);
  return (
    <div className="flow-stage">
      {assembling ? (
        <Fallback fallback={flat}>
          <AssembleStage {...props} event={event ?? null} {...(onReadBrief ? { onReadBrief } : {})} />
        </Fallback>
      ) : view !== "2d" ? (
        <Fallback fallback={flat}>
          <FlowScene {...props} event={event ?? null} ride={riding} lite={narrow} {...(onReadBrief ? { onReadBrief } : {})} />
        </Fallback>
      ) : (
        flat
      )}
      <div className="flow-legend" aria-label="Who the agents are">
        <div><span className="legend-dot ours" /> <strong>Researcher: our agent.</strong> It runs the CoinGecko workflow and checks every figure in the brief.</div>
        <div><span className="legend-dot rap" /> <strong>Specialists: hired through the Reddi Agent Protocol</strong> for each run. Any of them can be swapped for a better agent without changing the Researcher&apos;s workflow.</div>
      </div>
      {canMove && (
        <div className="view-toggle" role="group" aria-label="Flow view">
          {(["2d", "3d", "ride", "assemble"] as const).map((v) => (
            <button key={v} type="button" onClick={() => pick(v)} aria-pressed={view === v}>
              {LABEL[v]}
            </button>
          ))}
        </div>
      )}
      {canMove && <SoundToggle on={assembling} />}
    </div>
  );
}
