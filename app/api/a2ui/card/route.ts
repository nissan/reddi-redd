import { NextResponse } from "next/server";
import { store } from "../../../../lib/server/store.ts";
import { cardMessages } from "../../../../src/a2ui/brief-view.ts";
import { MINT } from "../../../../src/agent.ts";
import { buildView } from "../../../../src/view.ts";

export const runtime = "nodejs";

/**
 * The newest finished brief on a mint as a compact A2UI 1.0 due-diligence card (#77, for GapWatch
 * #65). Free: it reads the stored run and starts nothing. Figures are bindings into data built from
 * that run; the view passes the official A2UI core before it is returned, or the answer is 422.
 */
export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint")?.trim() ?? "";
  if (!MINT.test(mint)) return NextResponse.json({ error: "bad_request", message: "send ?mint=<Solana mint>" }, { status: 400 });
  const run = await store().latestBrief(mint);
  if (!run?.brief) return NextResponse.json({ error: "no_brief", message: "No finished brief for this mint yet. Quote and run one with POST /api/brief." }, { status: 404 });
  const built = cardMessages(buildView(run.brief), `card_${run.id.replace(/[^A-Za-z0-9_]/g, "_")}`, { runId: run.id });
  if (!built.ok) return NextResponse.json({ error: "view_refused", runId: run.id, reasons: built.reasons }, { status: 422 });
  return NextResponse.json(
    { runId: run.id, startedAt: run.createdAt, synthetic: run.mode !== "live" || run.brief.synthetic, catalogId: built.catalogId, messages: built.messages },
    { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } },
  );
}
