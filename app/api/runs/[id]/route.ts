import { NextResponse } from "next/server";
import { store } from "../../../../lib/server/store.ts";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "no such run" }, { status: 404 });
  const after = Number(new URL(req.url).searchParams.get("after") ?? "0") || 0;
  const run = await store().get(id);
  if (!run) return NextResponse.json({ error: "no such run" }, { status: 404 });
  return NextResponse.json({ run, events: await store().events(id, after) });
}
