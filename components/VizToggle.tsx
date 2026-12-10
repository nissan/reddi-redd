"use client";
/**
 * The one 3D / Traditional (2D) toggle for every visual on a page (#149, REDD-058).
 * Brief visuals (#133) and post-quantum visuals (#146) both use it, so one pick switches
 * both without a reload, and a pick made in another tab is followed through the storage event.
 * A stored pick wins; otherwise reduced motion starts in 2D. Print forces 2D in CSS.
 */
import { useEffect, useSyncExternalStore } from "react";
import { createVizModeStore, initialVizMode, VIZ_MODE_KEY, type VizMode } from "../lib/client/vizMode.ts";

const store = createVizModeStore("3d");
let started = false;

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  let stored: string | null = null;
  try { stored = localStorage.getItem(VIZ_MODE_KEY); } catch { /* storage blocked */ }
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  store.set(initialVizMode(stored, reduce));
  window.addEventListener("storage", (e) => { if (e.key === VIZ_MODE_KEY) store.follow(e.newValue); });
}

/** The page's shared pick and a setter that every toggle on the page follows. */
export function useVizMode(): [VizMode, (m: VizMode) => void] {
  useEffect(start, []);
  const mode = useSyncExternalStore(store.subscribe, store.get, () => "3d" as VizMode);
  const choose = (m: VizMode) => {
    store.set(m);
    try { localStorage.setItem(VIZ_MODE_KEY, m); } catch { /* storage blocked */ }
  };
  return [mode, choose];
}

export function VizToggle({ mode, onChange, label = "How the visuals are drawn" }: { mode: VizMode; onChange: (m: VizMode) => void; label?: string }) {
  const tabs: Array<[VizMode, string]> = [["3d", "3D / Motion"], ["2d", "Traditional (2D)"]];
  return (
    <div className="viz-tabs" role="tablist" aria-label={label}>
      {tabs.map(([m, text]) => (
        <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => onChange(m)}>{text}</button>
      ))}
      <span className="viz-print-hint">Prints as 2D</span>
    </div>
  );
}
