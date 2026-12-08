import { after, NextResponse } from "next/server";
import { admit, RunRefused } from "../../../lib/server/runs.ts";
import { liveConfig } from "../../../lib/server/config.ts";
import { store } from "../../../lib/server/store.ts";

export const runtime = "nodejs";
// A paid run takes one to three minutes of model time; it runs after the response.
export const maxDuration = 300;

export async function GET() {
  const cfg = liveConfig();
  const runs = await store().recent(30);
  return NextResponse.json({ live: { ready: cfg.ready, dailyCap: cfg.dailyCap, autoMaxUsdc: cfg.autoMaxUsdc }, runs });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { mode?: string; mint?: string; query?: string };
  const mode = body.mode === "live" ? "live" : "fixture";
  const mint = String(body.mint ?? "").trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return NextResponse.json({ error: "confirm a Solana mint first" }, { status: 400 });
  try {
    const { id, execute } = await admit(mode, String(body.query ?? mint).slice(0, 80), mint);
    after(execute);
    return NextResponse.json({ id }, { status: 202 });
  } catch (error) {
    if (error instanceof RunRefused) return NextResponse.json({ error: error.message, runningId: error.runningId }, { status: error.status });
    return NextResponse.json({ error: "could not start the run" }, { status: 500 });
  }
}
