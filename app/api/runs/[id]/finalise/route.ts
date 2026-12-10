import { NextResponse } from "next/server";
import { finalise } from "../../../../../lib/server/deeper.ts";
import { RunRefused } from "../../../../../lib/server/runs.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Finalise (#144): close this brief's open Budget. Unreserved USDC returns to the buyer at once. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "no such run" }, { status: 404 });
  try {
    const s = await finalise(id);
    if (s.status === "close-failed") return NextResponse.json({ error: "The Budget could not be closed just now. Press Finalise again; it is also retried by itself, and can be closed in the RAP app." }, { status: 502 });
    return NextResponse.json({ status: s.status, ...(s.closeSignature ? { closeSignature: s.closeSignature } : {}) });
  } catch (error) {
    if (error instanceof RunRefused) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "could not finalise" }, { status: 500 });
  }
}
