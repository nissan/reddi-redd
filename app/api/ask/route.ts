import { NextResponse } from "next/server";
import { ask, loadView, type Target } from "../../../lib/server/concierge.ts";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Ask the brief (#82): a question about a finished brief, answered as A2UI 1.0 messages. */
export async function POST(req: Request) {
  let body: { question?: unknown; recorded?: unknown; run?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "send JSON" }, { status: 400 });
  }
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 300) : "";
  if (!question) return NextResponse.json({ error: "ask a question" }, { status: 400 });
  const target: Target | null = typeof body.recorded === "string" ? { recorded: body.recorded } : typeof body.run === "string" ? { run: body.run } : null;
  if (!target) return NextResponse.json({ error: "name a run or a recording" }, { status: 400 });
  const view = await loadView(target);
  if (!view) return NextResponse.json({ error: "no finished brief to ask about" }, { status: 404 });
  return NextResponse.json(await ask(question, view));
}
