import { after, NextResponse } from "next/server";
import { sweepIdle } from "../../../lib/server/deeper.ts";
import { admit, admitRefresh, admitStock, RunRefused } from "../../../lib/server/runs.ts";
import { liveConfig } from "../../../lib/server/config.ts";
import { store } from "../../../lib/server/store.ts";
import { pickExamples, pinnedIds } from "../../../lib/examples.ts";
import { CURRENT_REPORT_VERSION } from "../../../src/reportVersion.ts";

export const runtime = "nodejs";
// A paid run takes two to five minutes of model time; it runs after the response.
// 800 s is the Vercel Pro ceiling with Fluid compute: a run with a retry can pass 300 s (#59).
export const maxDuration = 800;

export async function GET() {
  const cfg = liveConfig();
  await store().expireStale().catch(() => []);
  // Close Go deeper Budgets left idle past the hour (#144), after this response.
  after(() => sweepIdle().then(() => undefined, () => undefined));
  const [rows, running] = await Promise.all([store().recent(60), store().running()]);
  const examples = pickExamples(rows, pinnedIds(process.env.REDD_EXAMPLE_RUNS));
  // The list carries no brief bodies: the home page only links to them.
  // Each row carries its report version (#117) so the list can mark older briefs.
  const runs = rows.slice(0, 30).map(({ briefMarkdown: _b, briefJson: _j, brief: _s, glance: _g, deeper: _d, ...r }) => ({ ...r, deeperOpen: _d?.status === "open" }));
  return NextResponse.json({
    reportVersion: CURRENT_REPORT_VERSION,
    live: { ready: cfg.ready, dailyCap: cfg.dailyCap, autoMaxUsdc: cfg.autoMaxUsdc, stockReady: cfg.stockReady },
    running: running ? { id: running.id, query: running.query, createdAt: running.createdAt } : null,
    examples,
    runs,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { mode?: string; mint?: string; query?: string; kind?: string; rwaId?: string; refreshOf?: string };
  // Refresh an older brief to the latest version (#117): token and mode come from the stored run.
  if (body.refreshOf !== undefined) {
    const old = String(body.refreshOf);
    if (!/^[0-9a-f-]{36}$/.test(old)) return NextResponse.json({ error: "no such run" }, { status: 404 });
    try {
      const r = await admitRefresh(old);
      if ("reused" in r) return NextResponse.json({ id: r.reused, reused: true }, { status: 200 });
      after(r.execute);
      return NextResponse.json({ id: r.id, refreshOf: old }, { status: 202 });
    } catch (error) {
      if (error instanceof RunRefused) return NextResponse.json({ error: error.message, runningId: error.runningId }, { status: error.status });
      return NextResponse.json({ error: "could not start the refresh" }, { status: 500 });
    }
  }
  const mode = body.mode === "live" ? "live" : "fixture";
  const mint = String(body.mint ?? "").trim();
  const rwaId = String(body.rwaId ?? "").trim();
  const stock = body.kind === "stock";
  if (stock && !/^[a-z0-9][a-z0-9-]{0,79}$/.test(rwaId)) return NextResponse.json({ error: "pick a tokenized stock first" }, { status: 400 });
  if (!stock && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return NextResponse.json({ error: "confirm a Solana mint first" }, { status: 400 });
  try {
    const query = String(body.query ?? (stock ? rwaId : mint)).slice(0, 80);
    const { id, execute } = stock ? await admitStock(mode, query, rwaId) : await admit(mode, query, mint);
    after(execute);
    return NextResponse.json({ id }, { status: 202 });
  } catch (error) {
    if (error instanceof RunRefused) return NextResponse.json({ error: error.message, runningId: error.runningId }, { status: error.status });
    return NextResponse.json({ error: "could not start the run" }, { status: 500 });
  }
}
