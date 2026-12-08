import { after, NextResponse } from "next/server";
import { admit, admitStock, RunRefused } from "../../../lib/server/runs.ts";
import { liveConfig } from "../../../lib/server/config.ts";
import { store } from "../../../lib/server/store.ts";
import { pickExamples, pinnedIds } from "../../../lib/examples.ts";

export const runtime = "nodejs";
// A paid run takes two to five minutes of model time; it runs after the response.
// 800 s is the Vercel Pro ceiling with Fluid compute: a run with a retry can pass 300 s (#59).
export const maxDuration = 800;

export async function GET() {
  const cfg = liveConfig();
  await store().expireStale().catch(() => []);
  const [rows, running] = await Promise.all([store().recent(60), store().running()]);
  const examples = pickExamples(rows, pinnedIds(process.env.REDD_EXAMPLE_RUNS));
  // The list carries no brief bodies: the home page only links to them.
  const runs = rows.slice(0, 30).map(({ briefMarkdown: _b, briefJson: _j, brief: _s, ...r }) => r);
  return NextResponse.json({
    live: { ready: cfg.ready, dailyCap: cfg.dailyCap, autoMaxUsdc: cfg.autoMaxUsdc, stockReady: cfg.stockReady },
    running: running ? { id: running.id, query: running.query, createdAt: running.createdAt } : null,
    examples,
    runs,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { mode?: string; mint?: string; query?: string; kind?: string; rwaId?: string };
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
