"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { marked } from "marked";
import type { Stamped } from "../../../src/events.ts";
import { fold, hop, networkLabel } from "../../../lib/client/flow.ts";
import { schedule } from "../../../lib/client/replay.ts";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import { FlowView } from "../../../components/FlowView.tsx";

// WebGL scene, client-only; the SVG view stands in while it loads and when 3D is off.
const FlowScene = dynamic(() => import("../../../components/FlowScene.tsx"), { ssr: false, loading: () => null });

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
import { EventList } from "../../../components/EventList.tsx";

marked.use({ renderer: { html: () => "" } });

interface Run {
  id: string;
  createdAt: string;
  mode: "live" | "fixture";
  status: "running" | "done" | "failed";
  briefMarkdown: string | null;
  chargedUsdc: string;
  query: string;
}

const SPEEDS = [
  { label: "1x", value: 1 },
  { label: "1/5x", value: 0.2 },
  { label: "1/10x", value: 0.1 },
];

export function RunView({ id }: { id: string }) {
  const [run, setRun] = useState<Run | null>(null);
  const [events, setEvents] = useState<Stamped[]>([]);
  const [shown, setShown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [replay, setReplay] = useState<{ speed: number; playing: boolean } | null>(null);
  const [speed, setSpeed] = useState(0.2);
  const [view, setView] = useState<"3d" | "2d">("2d");
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && webglOk()) setView("3d");
  }, []);
  const lastSeq = useRef(0);

  // Poll the stored event stream until the run finishes.
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/api/runs/${id}?after=${lastSeq.current}`, { cache: "no-store" });
        const body = (await res.json()) as { run?: Run; events?: Stamped[]; error?: string };
        if (!res.ok || !body.run) throw new Error(body.error ?? `HTTP ${res.status}`);
        if (stop) return;
        setRun(body.run);
        if (body.events?.length) {
          lastSeq.current = body.events.at(-1)!.seq;
          setEvents((prev) => [...prev, ...body.events!]);
        }
        if (body.run.status === "running") timer = setTimeout(tick, 1000);
      } catch (e) {
        if (!stop) setError(e instanceof Error ? e.message : String(e));
      }
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id]);

  const beats = useMemo(() => (replay ? schedule(events.map((e) => Date.parse(e.at)), { speed: replay.speed }) : []), [events, replay?.speed]);

  // Live: show each arriving event for a moment so bursts stay readable. Replay: follow the schedule.
  useEffect(() => {
    if (shown >= events.length) return;
    if (replay && !replay.playing) return;
    const delay = replay ? beats[shown]?.delayMs ?? 800 : shown === 0 ? 0 : 450;
    const t = setTimeout(() => setShown((n) => Math.min(n + 1, events.length)), delay);
    return () => clearTimeout(t);
  }, [shown, events.length, replay, beats]);

  const state = useMemo(() => fold(events, shown), [events, shown]);
  const current = shown > 0 ? hop(events[shown - 1]!) : null;
  const cluster = state.settlement === "solana-devnet" ? "?cluster=devnet" : "";
  const nextBeat = replay && shown < events.length ? beats[shown] : undefined;
  const finished = run && run.status !== "running";
  const caughtUp = shown >= events.length;

  return (
    <main className="run">
      <header className="run-head">
        <a href="/" className="back">← New brief</a>
        <h1>{state.asset ?? run?.query ?? "Run"}</h1>
        <div className={`mode-badge ${replay ? "badge-replay" : finished ? "badge-done" : "badge-live"}`}>
          {replay
            ? `Replay at ${SPEEDS.find((s) => s.value === replay.speed)?.label} · original run ${run ? new Date(run.createdAt).toLocaleString() : ""}`
            : finished
              ? `Finished ${run ? new Date(run.createdAt).toLocaleString() : ""}`
              : "Live"}
        </div>
      </header>
      <p className="network">{networkLabel(state)}</p>
      {error && <p className="error">Could not load this run: {error}</p>}

      <section className="stage">
        <div className="flow-wrap">
          <div className="view-toggle" role="group" aria-label="Flow view">
            <button className={view === "3d" ? "on" : ""} onClick={() => setView("3d")}>3D</button>
            <button className={view === "2d" ? "on" : ""} onClick={() => setView("2d")}>2D</button>
          </div>
          {view === "3d" ? <FlowScene state={state} current={current} animKey={shown} /> : <FlowView state={state} current={current} animKey={shown} />}
          <AnimatePresence>
            {state.finished && (
              <motion.div className={`finish-card ${state.finished.ok ? "ok" : "bad"}`} style={{ x: "-50%" }} initial={{ opacity: 0, y: 24, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 220, damping: 18 }}>
                <b>{state.finished.ok ? "Brief ready" : "Run failed"}</b>
                <span>{state.chargedUsdc.toFixed(6)} USDC charged{state.settlement === "solana-devnet" ? " on Solana devnet" : state.settlement === "none" ? " (synthetic, nothing paid)" : ""}</span>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {nextBeat?.compressedFromMs && replay?.playing && (
              <motion.div key={shown} className="thinking" style={{ x: "-50%" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                specialist thinking: {(nextBeat.compressedFromMs / 1000).toFixed(1)} s real time, compressed
              </motion.div>
            )}
          </AnimatePresence>
          <div className="totals">
            <span>CoinGecko calls: {state.coingeckoCalls}</span>
            <span>Charged: {state.chargedUsdc.toFixed(6)} USDC</span>
            <span>
              Event {shown} of {events.length}
              {run?.status === "running" ? " (more coming)" : ""}
            </span>
          </div>
        </div>
        <aside className="side">
          <div className="controls">
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Replay speed">
              {SPEEDS.map((s) => (
                <option key={s.label} value={s.value}>{s.label}</option>
              ))}
            </select>
            <button disabled={!finished} onClick={() => { setReplay({ speed, playing: true }); setShown(0); }}>
              Replay
            </button>
            <button disabled={!replay} onClick={() => setReplay((r) => (r ? { ...r, playing: !r.playing } : r))}>
              {replay?.playing ? "Pause" : "Play"}
            </button>
            <button disabled={!replay || caughtUp} onClick={() => { setReplay((r) => (r ? { ...r, playing: false } : r)); setShown((n) => Math.min(n + 1, events.length)); }}>
              Step
            </button>
          </div>
          <input
            className="scrub"
            type="range"
            min={0}
            max={events.length}
            value={shown}
            disabled={!finished}
            onChange={(e) => { setReplay((r) => ({ speed: r?.speed ?? speed, playing: false })); setShown(Number(e.target.value)); }}
            aria-label="Scrub through events"
          />
          <EventList events={events} shown={shown} cluster={cluster} onPick={(i) => { setReplay((r) => ({ speed: r?.speed ?? speed, playing: false })); setShown(i); }} />
        </aside>
      </section>

      {state.finished && !state.finished.ok && <p className="error">The run failed: {state.finished.error}. Anything charged is listed above; the Budget is closed.</p>}
      {run?.briefMarkdown && caughtUp && (
        <section className="brief" dangerouslySetInnerHTML={{ __html: marked.parse(run.briefMarkdown) as string }} />
      )}
    </main>
  );
}
