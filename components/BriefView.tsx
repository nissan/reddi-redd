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
import { useMemo } from "react";
import { dataModelOfBrief, type Component } from "@redditech/reddi-ui";
import { BriefView as PlainBrief, Surface } from "@redditech/reddi-ui/react";
import "@redditech/reddi-ui/react/styles.css";
import type { BriefView as View } from "../src/view.ts";
import type { GlanceSpec } from "../src/a2ui/glance.ts";
import { useVizMode, VizToggle } from "./VizToggle.tsx";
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
          <VizToggle mode={mode} onChange={setMode} />
        </div>
      )}
      {glance && mode === "3d" ? <div className="viz-mode-3d"><MotionSurface components={components} model={model} fallback={flat} /></div> : flat}
    </>
  );
}

