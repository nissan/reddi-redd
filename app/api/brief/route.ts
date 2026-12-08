import { after, NextResponse } from "next/server";
import { agentBrief } from "../../../lib/server/agent.ts";
import { liveConfig } from "../../../lib/server/config.ts";

export const runtime = "nodejs";
// A paid run takes one to three minutes; callers may wait up to 240 s, then poll.
// 800 s is the Vercel Pro ceiling with Fluid compute: a run with a retry can pass 300 s (#59).
export const maxDuration = 800;

/** Agent API (issue #60): POST a mint, get the checked brief as JSON. See docs/API.md. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const reply = await agentBrief(body, new URL(req.url).origin);
  if (reply.pending) after(reply.pending);
  return NextResponse.json(reply.body, { status: reply.status });
}

/** A short self-description, so a person or agent that GETs the endpoint learns how to call it. */
export async function GET(req: Request) {
  const cfg = liveConfig();
  const origin = new URL(req.url).origin;
  return NextResponse.json({
    endpoint: `${origin}/api/brief`,
    method: "POST",
    body: { mint: "exact Solana mint (required to run)", mode: "live | synthetic (default live)", max_usdc: "optional cap, lowers the app's cap", wait_seconds: "0-240, default 240" },
    unattendedCapUsdc: cfg.autoMaxUsdc.toFixed(6),
    live: { ready: cfg.ready, dailyRuns: cfg.dailyCap },
    mcp: `${origin}/api/mcp`,
    docs: "https://github.com/nissan/reddi-redd/blob/main/docs/API.md",
  });
}
