import { NextResponse } from "next/server";
import { openForSaved } from "../../../../../lib/server/deeper.ts";
import { RunRefused } from "../../../../../lib/server/runs.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Open a new Budget on a saved report (#144), so a reader can pay to go deeper on it. Same guards
 * as a paid run: live runs configured, none in progress, and it counts against the daily cap.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "no such run" }, { status: 404 });
  try {
    const s = await openForSaved(id);
    return NextResponse.json({ status: s.status, budget: s.budget.budget, openSignature: s.budget.openSignature });
  } catch (error) {
    if (error instanceof RunRefused) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "could not open a budget" }, { status: 500 });
  }
}
