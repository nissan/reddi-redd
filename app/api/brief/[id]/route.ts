import { NextResponse } from "next/server";
import { runView } from "../../../../lib/server/agent.ts";
import { store } from "../../../../lib/server/store.ts";

export const runtime = "nodejs";

/** Poll a brief started through the agent API (or the web page): status, then the JSON brief. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "not_found", message: "no such run" }, { status: 404 });
  const run = await store().get(id);
  if (!run) return NextResponse.json({ error: "not_found", message: "no such run" }, { status: 404 });
  return NextResponse.json(await runView(run, new URL(req.url).origin));
}
