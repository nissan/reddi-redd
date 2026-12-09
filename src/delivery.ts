/**
 * The last step of a run as the web page shows it (#87): the Researcher composes the
 * brief UI and returns it to the reader's browser.
 *
 * The runner does not emit this event. The web API derives it when it serves a finished
 * run whose brief exists, counting what the served view actually contains, so the flow
 * never claims more than the page receives. It is never stored and costs nothing.
 */
import type { Stamped } from "./events.ts";
import type { BriefView } from "./view.ts";

export type Delivered = Extract<Stamped, { type: "brief.delivered" }>;

export function deliveredEvent(events: Stamped[], view: BriefView | null, markdown: boolean): Delivered | null {
  const last = events.at(-1);
  const finished = events.find((e) => e.type === "run.finished");
  if (!last || !finished || finished.type !== "run.finished" || !finished.ok) return null;
  if (!view && !markdown) return null;
  if (events.some((e) => e.type === "brief.delivered")) return null;
  const sentences = view ? view.sections.reduce((n, s) => n + s.sentences.length, 0) + (view.summary?.sentences.length ?? 0) : 0;
  return {
    type: "brief.delivered",
    format: view ? "view" : "markdown",
    answers: view?.answers.length ?? 0,
    sentences,
    figures: view ? Object.keys(view.observations).length : 0,
    receipts: view?.payments?.charges.length ?? 0,
    seq: last.seq + 1,
    // Just after the last stored event, so a replay paces it like any other hop.
    at: new Date(Date.parse(last.at) + 1).toISOString(),
  };
}
