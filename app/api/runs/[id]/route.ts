import { after as afterResponse, NextResponse } from "next/server";
import { sweepIdle } from "../../../../lib/server/deeper.ts";
import { deeperPublic, type DeeperState } from "../../../../src/deeper.ts";
import { RUN_LIFETIME_MS, store } from "../../../../lib/server/store.ts";
import { buildView, crossCheckView, keyExposureView } from "../../../../src/view.ts";
import { deliveredEvent } from "../../../../src/delivery.ts";
import { checkGlance, ruleGlance, type GlanceSpec } from "../../../../src/a2ui/glance.ts";
import { addedSince, CURRENT_REPORT_VERSION, isLatest, isStockRun } from "../../../../src/reportVersion.ts";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "no such run" }, { status: 404 });
  const after = Number(new URL(req.url).searchParams.get("after") ?? "0") || 0;
  let run = await store().get(id);
  // A run the host killed stays "running" in the store; close it so the view stops waiting (#59).
  if (run?.status === "running" && (await store().expireStale().catch(() => [] as string[])).includes(id)) run = await store().get(id);
  if (!run) return NextResponse.json({ error: "no such run" }, { status: 404 });
  // Close any Go deeper Budget left idle past the hour (#144), after this response.
  if (run.deeper?.status === "open") afterResponse(() => sweepIdle().then(() => undefined, () => undefined));
  // The structured brief goes out as its reading view (#58, #42); the raw Brief stays on the server.
  // The machine-readable brief has its own endpoint (/api/brief/[id]); don't send it on every poll.
  const { brief: storedBrief, briefJson: _json, glance: stored, deeper: deeperState, ...base } = run;
  const brief = storedBrief ? withRunClose(storedBrief, deeperState) : storedBrief;
  // The open Budget for paid Go deeper (#144), without its nonce or call sequences.
  const rest = { ...base, deeper: deeperState && brief?.payments ? deeperPublic(deeperState, brief.payments.calls) : null };
  const view = brief ? buildView(brief) : null;
  // The independent cross-check (#99) beside the brief, not inside the shared catalog's view.
  const crossCheck = brief ? crossCheckView(brief) : null;
  // Control keys and post-quantum exposure (#111), beside the brief like the cross-check.
  const keyExposure = brief ? keyExposureView(brief) : null;
  // The brief's visuals (#89): as composed after the run finished, else the rule layout. A run still
  // inside its function's lifetime may yet get the model's layout, so the page keeps asking.
  const composing = run.status === "done" && !stored && Date.now() - Date.parse(run.createdAt) < RUN_LIFETIME_MS;
  const glance: GlanceSpec | null = view ? servedGlance(stored ?? null, view, composing) : null;
  if (run.status === "running") return NextResponse.json({ run: { ...rest, view, crossCheck, keyExposure }, events: await store().events(id, after) });
  const version = await versionInfo(run);
  // A finished run's stream ends with the hand-off of the brief UI to this browser (#87),
  // derived here from what is being served, never stored.
  const all = await store().events(id, 0);
  const delivered = deliveredEvent(all, view, Boolean(run.briefMarkdown));
  const events = [...all, ...(delivered ? [delivered] : [])].filter((e) => e.seq > after);
  return NextResponse.json({ run: { ...rest, view, glance, crossCheck, keyExposure, version }, events });
}

/**
 * The report version of a finished brief (#117): whether it is the latest, what the latest adds,
 * and the newest latest-version brief of the same token and mode, which an older page links to.
 */
async function versionInfo(run: NonNullable<Awaited<ReturnType<ReturnType<typeof store>["get"]>>>) {
  if (run.reportVersion === null || !run.mint || isStockRun(run.mint)) return null;
  const latest = isLatest(run.reportVersion) ? undefined : await store().latestBrief(run.mint, run.mode).catch(() => undefined);
  const newer = latest && latest.id !== run.id && isLatest(latest.reportVersion) ? { id: latest.id, createdAt: latest.createdAt } : null;
  return {
    reportVersion: run.reportVersion,
    latestVersion: CURRENT_REPORT_VERSION,
    adds: addedSince(run.reportVersion).map((v) => v.adds),
    newer,
  };
}

/**
 * The visuals to serve: the stored layout when it passes today's checks, else the rule layout.
 * A layout stored under an older, looser check would make the page drop every visual, so it is
 * re-checked on the way out rather than trusted (#117).
 */
function servedGlance(stored: GlanceSpec | null, view: NonNullable<ReturnType<typeof buildView>>, composing: boolean): GlanceSpec {
  if (!stored) return { source: "rules", components: ruleGlance(view), ...(composing ? { pending: true } : {}) };
  const checked = checkGlance(stored.components, view);
  if (checked.ok) return stored;
  return { source: "rules", fallbackReason: "the layout stored with this run does not pass today's evidence checks", components: ruleGlance(view) };
}

/**
 * A run that left its Budget open for Go deeper (#144) stored no close transaction with its
 * payments; once that Budget is closed, show its close like any other run's.
 */
function withRunClose<B extends { payments?: { budget: string; closeSignature?: string } }>(brief: B, deeper: DeeperState | null | undefined): B {
  if (!brief.payments || brief.payments.closeSignature || !deeper) return brief;
  const own = [deeper, ...(deeper.earlier ?? [])].find((d) => d.budget.budget === brief.payments!.budget && d.closeSignature);
  return own ? { ...brief, payments: { ...brief.payments, closeSignature: own.closeSignature } } : brief;
}
