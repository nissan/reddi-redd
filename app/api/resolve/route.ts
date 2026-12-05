import { NextResponse } from "next/server";
import { candidates } from "../../../lib/server/runs.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const mode = url.searchParams.get("mode") === "live" ? "live" : "fixture";
  if (!q) return NextResponse.json({ error: "enter a token name, symbol or mint" }, { status: 400 });
  try {
    return NextResponse.json(await candidates(mode, q));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "lookup failed" }, { status: 502 });
  }
}
