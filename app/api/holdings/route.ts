import { NextResponse } from "next/server";
import { HoldingsRefused, walletCheck } from "../../../lib/server/holdings.ts";
import { liveConfig } from "../../../lib/server/config.ts";

export const runtime = "nodejs";

/** Check my wallet (issue #61): read-only holdings, ranked by a CoinGecko safety baseline. Nothing is signed or stored. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("mode") === "live" ? "live" : "fixture";
  const owner = (url.searchParams.get("owner") ?? "").trim();
  if (mode === "live") {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) return NextResponse.json({ error: "not a Solana wallet address" }, { status: 400 });
    if (!liveConfig().ready) return NextResponse.json({ error: "Live checks are not configured on this deployment. Try the sample wallet." }, { status: 503 });
  }
  try {
    return NextResponse.json(await walletCheck(mode, owner), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    const status = e instanceof HoldingsRefused ? e.status : 502;
    return NextResponse.json({ error: e instanceof HoldingsRefused ? e.message : "The holdings check failed. Try again shortly." }, { status });
  }
}
