import { NextResponse } from "next/server";
import { quote, RunRefused } from "../../../lib/server/runs.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mint = (url.searchParams.get("mint") ?? "").trim();
  const mode = url.searchParams.get("mode") === "live" ? "live" : "fixture";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return NextResponse.json({ error: "not a Solana mint address" }, { status: 400 });
  try {
    return NextResponse.json(await quote(mode, mint));
  } catch (error) {
    const status = error instanceof RunRefused ? error.status : 502;
    return NextResponse.json({ error: error instanceof Error ? error.message : "quote failed" }, { status });
  }
}
