"use client";
/**
 * Renders an A2UI 1.0 surface built from the due-diligence catalog (#82) with the shared web
 * renderer (@redditech/reddi-ui/react, #75). Components read their values only from the
 * surface's data model, through "@path"; a surface that fails validation shows a note instead
 * of a broken answer.
 */
import { A2uiSurface as SharedSurface } from "@redditech/reddi-ui/react";
import type { A2uiMessage } from "../src/a2ui/catalog.ts";

export function A2uiSurface({ messages }: { messages: A2uiMessage[] }) {
  return (
    <div className="a2-surface">
      <SharedSurface
        messages={messages}
        frame="bare"
        validateOptions={{ textNumbers: "allow" }}
        fallback={<p className="unverified">This answer could not be drawn safely, so it is not shown.</p>}
      />
    </div>
  );
}
