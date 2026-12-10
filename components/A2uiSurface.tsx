"use client";
/**
 * Renders an A2UI 1.0 surface built from the due-diligence catalog (#82) with the shared web
 * renderer (@redditech/reddi-ui/react, #75). Components read their values only from the
 * surface's data model, through "@path"; a surface that fails validation shows a note instead
 * of a broken answer. In 3D mode (#151) the same components and bindings are drawn by the
 * motion renderers of #133, with the flat view kept for print and as the fallback.
 */
import { useMemo } from "react";
import { applyMessages } from "@redditech/reddi-ui";
import { A2uiSurface as SharedSurface } from "@redditech/reddi-ui/react";
import type { A2uiMessage } from "../src/a2ui/catalog.ts";
import type { VizMode } from "../lib/client/vizMode.ts";
import { MotionSurface } from "./motion/MotionSurface.tsx";

const OPTIONS = { textNumbers: "allow" } as const;

export function A2uiSurface({ messages, mode = "2d" }: { messages: A2uiMessage[]; mode?: VizMode }) {
  const fallback = <p className="unverified">This answer could not be drawn safely, so it is not shown.</p>;
  const flat = <SharedSurface messages={messages} frame="bare" validateOptions={OPTIONS} fallback={fallback} />;
  const surface = useMemo(() => [...applyMessages(messages).values()][0], [messages]);
  return (
    <div className="a2-surface">
      {mode === "3d" && surface ? <div className="viz-mode-3d"><MotionSurface components={surface.components} model={surface.model} validateOptions={OPTIONS} bare fallback={flat} /></div> : flat}
    </div>
  );
}
