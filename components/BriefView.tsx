"use client";
/**
 * The finished brief (#58 readable brief, #42 sentence audit), drawn from the shared catalog
 * (@redditech/reddi-ui, #74/#75). The page's brief is one catalog component bound to the
 * brief's data model; if that ever fails validation the same brief is drawn directly, with a
 * note, so a reader never gets a broken page (SC-033-03).
 *
 * Markup, styles, citation chips, the audit panel and in-browser receipt verification all live
 * in the package now; this file only chooses the catalog data.
 */
import { useEffect, useMemo, useState } from "react";
import { dataModelOfBrief, type Component } from "@redditech/reddi-ui";
import { BriefView as PlainBrief, Surface } from "@redditech/reddi-ui/react";
import "@redditech/reddi-ui/react/styles.css";
import type { BriefView as View } from "../src/view.ts";
import type { GlanceSpec } from "../src/a2ui/glance.ts";
import { initialVizMode, VIZ_MODE_KEY, type VizMode } from "../lib/client/vizMode.ts";
import { MotionSurface } from "./motion/MotionSurface.tsx";

export { ChargeStep, ObservationCard, short, sourceName } from "@redditech/reddi-ui/react";
export { STATUS_LABEL } from "@redditech/reddi-ui";

/** The standard brief as catalog data: one component bound to the brief's asset. */
export const BRIEF_COMPONENTS: Component[] = [{ id: "root", component: "DueDiligenceBrief", asset: { "@path": "/asset" } }];

/**
 * With `glance` (#89), the brief carries visuals an A2UI step composed into its slots: pictures
 * before "In short" and at the top of each answer's section, every figure bound to evidence.
 */
export function BriefView({ view, glance }: { view: View; glance?: GlanceSpec | null }) {
  const model = useMemo(() => dataModelOfBrief(view), [view]);
  const components = glance?.components?.length ? glance.components : BRIEF_COMPONENTS;
  const [mode, setMode] = useVizMode();
  const flat = (
    <Surface
      components={components}
      model={model}
      fallback={<Surface components={BRIEF_COMPONENTS} model={model} fallback={<PlainBrief view={view} />} />}
    />
  );
  return (
    <>
      {glance && (
        <div className="viz-bar">
          <p className="glance-note">
            {glance.source === "model"
              ? <>Visuals composed by {glance.model} as A2UI components and checked against the evidence.</>
              : glance.pending
                ? <>Visuals laid out by fixed rules for now; a model is composing its own layout, which replaces this when it passes the checks.</>
                : <>Visuals laid out by fixed rules as A2UI components{glance.fallbackReason ? <> ({glance.fallbackReason})</> : null}.</>}
          </p>
          <VizTabs mode={mode} onChange={setMode} />
        </div>
      )}
      {glance && mode === "3d" ? <div className="viz-mode-3d"><MotionSurface components={components} model={model} fallback={flat} /></div> : flat}
    </>
  );
}

/**
 * The reader's pick of view (#133). Server render and first paint use 3D so hydration matches;
 * the stored pick, or a reduced-motion preference, is applied straight after.
 */
function useVizMode(): [VizMode, (m: VizMode) => void] {
  const [mode, setMode] = useState<VizMode>("3d");
  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(VIZ_MODE_KEY); } catch { /* storage blocked */ }
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setMode(initialVizMode(stored, reduce));
  }, []);
  const choose = (m: VizMode) => {
    setMode(m);
    try { localStorage.setItem(VIZ_MODE_KEY, m); } catch { /* storage blocked */ }
  };
  return [mode, choose];
}

function VizTabs({ mode, onChange }: { mode: VizMode; onChange: (m: VizMode) => void }) {
  const tabs: Array<[VizMode, string]> = [["3d", "3D / Motion"], ["2d", "Traditional (2D)"]];
  return (
    <div className="viz-tabs" role="tablist" aria-label="How the visuals are drawn">
      {tabs.map(([m, label]) => (
        <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => onChange(m)}>{label}</button>
      ))}
      <span className="viz-print-hint">Prints as 2D</span>
    </div>
  );
}
