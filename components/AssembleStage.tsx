"use client";
/**
 * Assemble (#106): a pre-rendered robot video with this run's own story drawn on top.
 * The video is the same for every run; the overlay (route, caption, each specialist's
 * part, payment and receipt, the CoinGecko and Solana usage, the hand-off) is folded
 * from the run's stored events. The CoinGecko and Solana marks are shown as supplied,
 * beside the video, never altered or combined with the robot artwork.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LOGO, SPECIALIST, explain, type FlowState, type Hop } from "../lib/client/flow.ts";
import { CLIPS, ORDER, PARTS, PART_LABEL, clipFor, dockState, nextClip, type Clip } from "../lib/client/assemble.ts";
import type { Stamped } from "../src/events.ts";

type Props = {
  state: FlowState;
  current: Hop | null;
  animKey: number;
  event: Stamped | null;
  onReadBrief?: (e: React.MouseEvent) => void;
  /** The clip to open on. "Ride the beam" (#126) opens straight on the assembly after the ride. */
  from?: Clip;
  /**
   * Mounted but not yet shown ("Ride the beam", during the ride): the clips load and decode up front and
   * wait on their first frame, so the hand-off reveals a picture that is already there.
   */
  hold?: boolean;
};

const NAMES: Record<string, string> = { hub: "Researcher", coingecko: "CoinGecko API", solana: "Solana", browser: "Your browser", ...Object.fromEntries(PARTS.map((p) => [p, SPECIALIST[p].name])) };

export function AssembleStage({ state, current, animKey, event, onReadBrief, from = "core", hold = false }: Props) {
  const want: Clip = clipFor(state);
  const [clip, setClip] = useState<Clip>(from);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const next = nextClip(clip, want, ended);
    if (next !== clip) {
      setClip(next);
      setEnded(false);
    }
  }, [clip, want, ended]);
  // A replay starts the run over: start the video over too.
  const lastKey = useRef(animKey);
  useEffect(() => {
    if (animKey < lastKey.current) {
      setClip(from);
      setEnded(false);
      setBelow(null);
      for (const v of Object.values(videos.current)) {
        if (!v) continue;
        v.pause();
        v.currentTime = 0;
      }
      shown.current = from;
      if (!hold) videos.current[from]?.play().catch(() => undefined);
    }
    lastKey.current = animKey;
  }, [animKey, from, hold]);
  // One <video> per clip, stacked and loaded up front (#126 follow-up): switching clips shows an
  // element that is already decoded instead of reloading one, so there is no blank frame between
  // the assembly and the power-up. The clip that just ended stays underneath until the next one paints.
  const videos = useRef<Partial<Record<Clip, HTMLVideoElement | null>>>({});
  const [missing, setMissing] = useState(false);
  const [below, setBelow] = useState<Clip | null>(null);
  const shown = useRef<Clip>(clip);
  useEffect(() => {
    if (hold) return;
    const v = videos.current[clip];
    if (shown.current !== clip) setBelow(shown.current);
    shown.current = clip;
    if (!v) return;
    if (v.currentTime !== 0) v.currentTime = 0;
    v.play().catch(() => undefined);
  }, [clip, hold]);
  const stack = ORDER.slice(ORDER.indexOf(from));

  const caption = event ? explain(event, state) : null;
  // Opened straight on the assembly (Ride the beam), the report link waits for the finished robot.
  const landed = state.nodes.browser.status === "done" && (from === "core" || clip === "hero");
  const hired = PARTS.filter((p) => state.nodes[p].status !== "idle" || state.nodes[p].lines.length > 0);
  const solana = state.nodes.solana;
  return (
    <div className="assemble">
      <div className="assemble-screen">
        {!missing ? (
          stack.map((c) => (
            <video
              key={c}
              ref={(el) => {
                videos.current[c] = el;
              }}
              className={`assemble-video${c === clip ? " is-on" : c === below ? " is-below" : ""}`}
              src={CLIPS[c].src}
              poster={c === from ? CLIPS[c].poster : undefined}
              muted
              playsInline
              autoPlay={c === clip && !hold}
              preload="auto"
              {...(c === clip ? { "data-clip": clip } : {})}
              onEnded={() => c === clip && setEnded(true)}
              onPlaying={() => c === clip && setBelow(null)}
              loop={CLIPS[c].loop}
              onError={() => setMissing(true)}
              aria-hidden="true"
            />
          ))
        ) : (
          <div className="assemble-video assemble-fallback is-on" aria-hidden="true" />
        )}
        <div className={`assemble-hud${landed ? " assemble-done" : ""}`}>
          <AnimatePresence mode="wait">
            {current && (
              <motion.div key={animKey} className="ride-hud-hop" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                <div className="ride-route">
                  {NAMES[current.from] ?? current.from} → {NAMES[current.to] ?? current.to}
                </div>
                {caption && <p className="ride-caption">{caption}</p>}
              </motion.div>
            )}
          </AnimatePresence>
          <ol className="assemble-crew" aria-label="Specialists and the part each one becomes">
            {PARTS.map((p) => {
              const n = state.nodes[p];
              const dock = dockState(n.status);
              return (
                <li key={p} className={`crew crew-${dock}`} style={{ ["--who" as string]: SPECIALIST[p].colour }}>
                  <span className="crew-dot" aria-hidden="true" />
                  <span className="crew-name">{SPECIALIST[p].name}</span>
                  <span className="crew-part">{PART_LABEL[p]}</span>
                  <span className="crew-state">
                    {dock === "home" ? (hired.includes(p) ? n.lines[0] ?? "not hired" : "not hired") : dock === "powering" ? "working…" : dock === "out" ? "no usable answer" : n.lines.slice(0, 2).join(" · ")}
                  </span>
                </li>
              );
            })}
          </ol>
          {landed && (
            <div className="assemble-landing">
              <motion.a href="#brief" className="ride-landing" onClick={onReadBrief} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
                <strong>Report ready</strong> · Read the brief ↓
              </motion.a>
            </div>
          )}
        </div>
      </div>
      <div className="assemble-sources" aria-label="Data and payment sources used by this run">
        <div className={`source${state.coingeckoCalls ? " source-lit" : ""}`}>
          <img src={LOGO.coingecko} alt="CoinGecko" width={22} height={22} />
          <span>
            <strong>CoinGecko API</strong> {state.coingeckoCalls ? `${state.coingeckoCalls} call${state.coingeckoCalls === 1 ? "" : "s"}, every figure cited` : "waiting"}
          </span>
        </div>
        <div className={`source${solana.status !== "idle" ? " source-lit" : ""}`}>
          <img src={LOGO.solana} alt="Solana" width={22} height={22} />
          <span>
            <strong>Solana</strong> {solana.lines.length ? solana.lines.join(" · ") : state.settlement === "none" ? "free replay, nothing paid" : "waiting"}
            {state.chargedUsdc > 0 ? ` · ${state.chargedUsdc.toFixed(6)} USDC paid` : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
