"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DeeperPublic } from "../../../src/deeper.ts";
import { DeeperBudget } from "../../../components/DeeperBudget.tsx";
import { marked } from "marked";
import type { Stamped } from "../../../src/events.ts";
import { fold, hop, networkLabel, plural } from "../../../lib/client/flow.ts";
import { schedule } from "../../../lib/client/replay.ts";
import { rideDelay } from "../../../lib/client/ride.ts";
import { FlowStage } from "../../../components/FlowStage.tsx";
import { Counter } from "../../../components/Counter.tsx";
import { motion } from "motion/react";
import { EventList } from "../../../components/EventList.tsx";
import { BriefView } from "../../../components/BriefView.tsx";
import { Concierge } from "../../../components/Concierge.tsx";
import type { BriefView as View, CrossCheckView, KeyExposureView } from "../../../src/view.ts";
import { CrossCheckPanel } from "../../../components/CrossCheckPanel.tsx";
import { KeyExposurePanel } from "../../../components/KeyExposurePanel.tsx";
import type { GlanceSpec } from "../../../src/a2ui/glance.ts";
import "../../../components/report-ready.css";
import { TopBar } from "../../../components/Brandmark.tsx";

marked.use({ renderer: { html: () => "" } });

interface Run {
  id: string;
  createdAt: string;
  mode: "live" | "fixture";
  status: "running" | "done" | "failed";
  briefMarkdown: string | null;
  /** The structured reading view; null for runs stored before #58, which fall back to Markdown. */
  view?: View | null;
  /** The independent cross-check (#99); absent for runs stored before it. */
  crossCheck?: CrossCheckView | null;
  /** Control keys and post-quantum exposure (#111); absent for runs stored before it. */
  keyExposure?: KeyExposureView | null;
  /** The brief's visuals as composed by the A2UI step (#89). */
  glance?: GlanceSpec | null;
  chargedUsdc: string;
  query: string;
  /** Report version of a finished brief (#117); null for stock comparisons. */
  version?: VersionInfo | null;
  /** The older run this one refreshed (#117). */
  refreshOf?: string | null;
  /** The Go deeper Budget (#144): open until Finalise, or closed; null when none was kept. */
  deeper?: DeeperPublic | null;
  settlement?: string;
}

interface VersionInfo {
  reportVersion: number;
  latestVersion: number;
  adds: string[];
  newer: { id: string; createdAt: string } | null;
}

/** An older brief says so, links to the latest brief of its token or offers a refresh (#117). */
function VersionNotice({ id, version, mode }: { id: string; version: VersionInfo; mode: Run["mode"] }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; runningId?: string } | null>(null);
  if (version.reportVersion >= version.latestVersion) return null;
  async function refresh() {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refreshOf: id }) }).catch(() => null);
    const b = (await r?.json().catch(() => null)) as { id?: string; error?: string; runningId?: string } | null;
    if (r?.ok && b?.id) {
      window.location.assign(`/runs/${b.id}`);
      return;
    }
    setBusy(false);
    setMsg({ text: b?.error ?? "Could not start the refresh.", runningId: b?.runningId });
  }
  return (
    <section className="card version-notice" role="note">
      <p>
        <strong>Older version.</strong> This brief is report v{version.reportVersion}; the latest is v{version.latestVersion}, which adds {version.adds.join("; ")}.
      </p>
      {version.newer ? (
        <p>
          <a className="btn btn-small btn-primary" href={`/runs/${version.newer.id}`}>Open the latest brief</a>{" "}
          <span className="hint">from {new Date(version.newer.createdAt).toLocaleString()}</span>
        </p>
      ) : (
        <p>
          <button className="btn btn-small btn-primary" disabled={busy} onClick={refresh}>{busy ? "Starting…" : "Refresh to latest"}</button>{" "}
          <span className="hint">
            {mode === "live" ? "Starts a new paid devnet run for this token, paid in test USDC from our demo wallet." : "Starts a new synthetic run for this token. No payment."}
          </span>
        </p>
      )}
      {msg && <p className="error">{msg.text} {msg.runningId && <a href={`/runs/${msg.runningId}`}>Watch the run in progress</a>}</p>}
    </section>
  );
}

/**
 * Replay speeds (Nissan, 10 Dec): 1x by default. Current runs have about 42 events over 3 to 7 real
 * minutes; long model waits are already compressed, so a 1x replay takes about 26 s (about 77 s riding
 * the beam, which gives each hop at least one full ride). 1/5x took about 66 s (100 s riding) and 1/10x
 * about 100 s (130 s riding), which felt long, so the slow steps are now 1/2x and 1/4x. 2x and 3x (Nissan,
 * 10 Dec) also shrink the fixed pauses and each ride, so they really are faster.
 */
const SPEEDS = [
  { label: "3x", value: 3 },
  { label: "2x", value: 2 },
  { label: "1x", value: 1 },
  { label: "1/2x", value: 0.5 },
  { label: "1/4x", value: 0.25 },
];

export function RunView({ id }: { id: string }) {
  const [run, setRun] = useState<Run | null>(null);
  const [events, setEvents] = useState<Stamped[]>([]);
  const [shown, setShown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [replay, setReplay] = useState<{ speed: number; playing: boolean } | null>(null);
  const [speed, setSpeed] = useState(1);
  /** Riding the beam (#102): each hop stays on screen long enough for the camera to ride it. */
  const [riding, setRiding] = useState(false);
  const lastSeq = useRef(0);

  // After a Go deeper payment, Finalise or a new Budget (#144): fetch the run again once.
  const reload = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${id}?after=${lastSeq.current}`, { cache: "no-store" });
      const body = (await res.json()) as { run?: Run; events?: Stamped[] };
      if (!res.ok || !body.run) return;
      setRun(body.run);
      if (body.events?.length) {
        lastSeq.current = body.events.at(-1)!.seq;
        setEvents((prev) => [...prev, ...body.events!]);
      }
    } catch {
      // the page keeps what it has
    }
  }, [id]);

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
          const first = lastSeq.current === 0;
          lastSeq.current = body.events.at(-1)!.seq;
          setEvents((prev) => [...prev, ...body.events!]);
          // A run that had already finished when the page opened shows its brief at once;
          // the flow can still be replayed with the controls.
          if (first && body.run.status !== "running") setShown(body.events.length);
        }
        if (body.run.status === "running") timer = setTimeout(tick, 1000);
        // The model may still be composing the brief's visuals (#89): check again until it stores them.
        else if (body.run.glance?.pending) timer = setTimeout(tick, 5000);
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
    const base = replay ? beats[shown]?.delayMs ?? 800 : shown === 0 ? 0 : 450;
    const delay = rideDelay(base, riding, shown > 0 && hop(events[shown - 1]!) !== null, replay?.speed ?? 1);
    const t = setTimeout(() => setShown((n) => Math.min(n + 1, events.length)), delay);
    return () => clearTimeout(t);
  }, [shown, events.length, replay, beats, riding, events]);

  const state = useMemo(() => fold(events, shown), [events, shown]);
  // The heading names the token from everything received so far, so a replay starting over does not
  // drop back to the typed query ("JUP") until the asset event replays.
  const received = useMemo(() => fold(events), [events]);
  const current = shown > 0 ? hop(events[shown - 1]!) : null;
  const cluster = received.settlement === "solana-devnet" ? "?cluster=devnet" : "";
  const nextBeat = replay && shown < events.length ? beats[shown] : undefined;
  const finished = run && run.status !== "running";
  const caughtUp = shown >= events.length;
  const briefRef = useRef<HTMLDivElement>(null);

  // Turning on "Ride the beam" for a run that has already finished replays it from the start,
  // so there is something to ride. A paused or running replay is left where it is.
  const latest = useRef({ finished, caughtUp, replay, speed });
  useEffect(() => {
    latest.current = { finished, caughtUp, replay, speed };
  });
  const onRideChange = useCallback((on: boolean) => {
    setRiding(on);
    const now = latest.current;
    if (on && now.finished && now.caughtUp && !now.replay?.playing) {
      setReplay({ speed: now.speed, playing: true });
      setShown(0);
    }
  }, []);

  /** The "Report ready" link (#87): scroll to where the brief starts and move focus there. */
  function readBrief(e: React.MouseEvent) {
    const el = briefRef.current;
    if (!el) return;
    e.preventDefault();
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    el.focus({ preventScroll: true });
    history.replaceState(null, "", "#brief");
  }

  return (
    <main className="run">
      <TopBar>
        <a href="/#start" className="btn btn-small">New brief</a>
      </TopBar>
      <header className="run-head">
        <h1>{received.asset ?? run?.query ?? "Run"}</h1>
        <div className={`mode-badge ${replay ? "badge-replay" : finished ? "badge-done" : "badge-live"}`}>
          {replay
            ? `Replay at ${SPEEDS.find((s) => s.value === replay.speed)?.label} · original run ${run ? new Date(run.createdAt).toLocaleString() : ""}`
            : finished
              ? `Finished ${run ? new Date(run.createdAt).toLocaleString() : ""}`
              : run ? "Live" : error ? "Unavailable" : "Loading…"}
        </div>
      </header>
      <p className="network">
        {error && !received.data ? "Run details unavailable" : networkLabel(received)}
        {run?.version && <span className={`version-badge ${run.version.reportVersion >= run.version.latestVersion ? "is-latest" : "is-older"}`}>Report v{run.version.reportVersion}{run.version.reportVersion >= run.version.latestVersion ? " · latest" : ""}</span>}
      </p>
      {run?.version && finished && <VersionNotice id={id} version={run.version} mode={run.mode} />}
      {run?.view && finished && run.status === "done" && <DeeperBudget runId={id} deeper={run.deeper} paid={run.mode === "live" && Boolean(run.view.payments)} onChanged={reload} />}
      {run?.refreshOf && <p className="hint refreshed-from">Refreshed from an <a href={`/runs/${run.refreshOf}`}>older brief of this token</a>.</p>}
      {error && <p className="error">Could not load this run: {error}</p>}

      <section className="stage">
        <div className="flow-wrap">
          <FlowStage state={state} current={current} animKey={shown} event={shown > 0 ? events[shown - 1] : null} onRideChange={onRideChange} onReadBrief={readBrief} tempo={replay?.playing ? replay.speed : 1} />
          {nextBeat?.compressedFromMs && replay?.playing && (
            <div className="thinking">specialist thinking: {(nextBeat.compressedFromMs / 1000).toFixed(1)} s real time, compressed</div>
          )}
          <div className="totals">
            <span className="stat"><b><Counter value={state.coingeckoCalls} digits={0} /></b> CoinGecko calls</span>
            <span className="stat stat-pay"><b><Counter value={state.chargedUsdc} digits={6} /></b> USDC charged</span>
            <span>
              Event {shown} of {events.length}
              {run?.status === "running" ? " (more coming)" : ""}
            </span>
          </div>
          <div role="status" aria-live="polite">
          {state.delivered && (
            <motion.p
              className="report-ready"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
            >
              <span className="report-ready-mark" aria-hidden="true">✓</span>
              <span>
                <strong>Report ready.</strong> The Researcher composed the brief{state.delivered.format === "view" ? " from the shared reddi-ui catalog" : ""} and sent it to this page
                {state.delivered.format === "view" && state.delivered.figures ? `: ${[state.delivered.answers ? plural(state.delivered.answers, "answer") : "", plural(state.delivered.figures, "cited figure")].filter(Boolean).join(", ")}` : ""}.
              </span>
              <a href="#brief" onClick={readBrief}>Read the brief ↓</a>
            </motion.p>
          )}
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

      {state.finished && !state.finished.ok && <p className="error">The run failed: {state.finished.error}. {state.kind === "stock" ? "Nothing was paid." : "Anything charged is listed above; the Budget is closed."}</p>}
      <div id="brief" ref={briefRef} tabIndex={-1} className="brief-anchor">
      {run?.view && caughtUp && (
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
          <BriefView view={run.view} glance={run.glance} />
          {run.keyExposure && <KeyExposurePanel data={run.keyExposure} />}
          {run.crossCheck && <CrossCheckPanel data={run.crossCheck} />}
        </motion.div>
      )}
      {!run?.view && run?.briefMarkdown && caughtUp && (
        <motion.section
          className="brief"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          dangerouslySetInnerHTML={{ __html: marked.parse(run.briefMarkdown) as string }}
        />
      )}
      </div>
      {run?.view && finished && <Concierge view={run.view} target={{ run: id }} deeper={run.deeper} onChanged={reload} keyExposure={run.keyExposure} />}
    </main>
  );
}
