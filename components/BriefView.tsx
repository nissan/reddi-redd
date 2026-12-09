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

export { ChargeStep, ObservationCard, short, sourceName } from "@redditech/reddi-ui/react";
export { STATUS_LABEL } from "@redditech/reddi-ui";

/** The standard brief as catalog data: one component bound to the brief's asset. */
export const BRIEF_COMPONENTS: Component[] = [{ id: "root", component: "DueDiligenceBrief", asset: { "@path": "/asset" } }];

export function BriefView({ view }: { view: View }) {
  const model = useMemo(() => dataModelOfBrief(view), [view]);
  return <Surface components={BRIEF_COMPONENTS} model={model} fallback={<PlainBrief view={view} />} />;
}
