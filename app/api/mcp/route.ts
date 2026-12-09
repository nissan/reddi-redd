import { after, NextResponse } from "next/server";
import { agentBrief, findToken } from "../../../lib/server/agent.ts";
import { store } from "../../../lib/server/store.ts";
import { handleMcp } from "../../../src/mcp.ts";
import { buildView } from "../../../src/view.ts";

export const runtime = "nodejs";
// 800 s is the Vercel Pro ceiling with Fluid compute: a run with a retry can pass 300 s (#59).
export const maxDuration = 800;

/** Remote MCP server (Streamable HTTP, stateless, JSON responses) wrapping the agent API. See docs/API.md. */
export async function POST(req: Request) {
  const msg = await req.json().catch(() => undefined);
  if (msg === undefined) return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }, { status: 400 });
  const origin = new URL(req.url).origin;
  const res = await handleMcp(
    msg,
    {
      async findToken({ query, mode }) {
        const r = await findToken(mode === "live" || mode === undefined ? "live" : "fixture", query);
        return { body: r.body, isError: r.status !== 200 };
      },
      async brief({ mint, mode, max_usdc }) {
        const r = await agentBrief({ mint, mode, max_usdc, wait_seconds: 240 }, origin);
        if (r.pending) after(r.pending);
        return { body: r.body, isError: r.status >= 400 };
      },
      // A2UI (#77): the view is rebuilt from the stored run, never from the tool's JSON or a model's text.
      async briefView(body) {
        const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
        const run = id ? await store().get(id) : undefined;
        return run?.status === "done" && run.brief ? buildView(run.brief) : null;
      },
    },
    { name: "reddi-redd", version: "0.1.0" },
  );
  if (res === null) return new NextResponse(null, { status: 202 });
  return NextResponse.json(res);
}

/** No server-initiated stream: this server answers each POST with JSON. */
export async function GET() {
  return new NextResponse(null, { status: 405, headers: { allow: "POST" } });
}
