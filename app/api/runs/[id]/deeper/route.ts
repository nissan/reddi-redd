import { NextResponse } from "next/server";
import { goDeeper } from "../../../../../lib/server/deeper.ts";
import { RunRefused } from "../../../../../lib/server/runs.ts";
import { isDeeperTopic } from "../../../../../src/deeper.ts";

export const runtime = "nodejs";
// A free devnet model can take over four minutes to answer (see the providers' upstream timeout).
export const maxDuration = 800;

/**
 * Paid Go deeper (#144): ask one specialist for new findings on its section, paid from this
 * brief's open Budget. The answer is stored with the run; the page then asks /api/ask for the
 * Go deeper view again, which now holds the follow-up.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "no such run" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { topic?: unknown };
  const topic = typeof body.topic === "string" ? body.topic : "";
  if (!isDeeperTopic(topic)) return NextResponse.json({ error: "name a section: market, liquidity, safety or post-quantum" }, { status: 400 });
  try {
    const f = await goDeeper(id, topic);
    return NextResponse.json({
      topic: f.topic,
      costUsdc: f.payment.cost,
      receiptVerified: f.payment.receiptVerified,
      passed: f.findings.filter((x) => x.status === "ok").length,
      withheld: f.findings.filter((x) => x.status !== "ok").length,
      ...(f.failure ? { failure: f.failure } : {}),
    });
  } catch (error) {
    if (error instanceof RunRefused) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "the follow-up could not be made" }, { status: 500 });
  }
}
