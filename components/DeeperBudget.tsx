"use client";
/**
 * The brief's Go deeper Budget (#144). A paid run leaves its Budget open so a reader can pay
 * specialists to go deeper; Finalise closes it. A Budget nobody uses for an hour closes by itself.
 * On a saved report whose Budget is closed, a reader can open a new one under the paid-run guards.
 */
import { useState } from "react";
import type { DeeperPublic } from "../src/deeper.ts";

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function DeeperBudget({ runId, deeper, paid, onChanged }: { runId: string; deeper: DeeperPublic | null | undefined; paid: boolean; onChanged: () => void }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  if (!paid) return null;
  const post = async (path: "finalise" | "budget") => {
    setStep("busy");
    setMsg(null);
    try {
      const res = await fetch(`/api/runs/${runId}/${path}`, { method: "POST" });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) setMsg(body.error ?? `HTTP ${res.status}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setStep("idle");
      onChanged();
    }
  };
  const asked = deeper?.followUps.length ?? 0;
  if (deeper?.status === "open") {
    return (
      <section className="card deeper-budget is-open" aria-label="Go deeper budget">
        <p>
          <strong>Budget open for Go deeper.</strong> {deeper.totalUsdc} devnet USDC locked
          {asked ? `, ${deeper.spentUsdc} spent on ${asked} follow-up${asked === 1 ? "" : "s"}` : ", nothing spent on follow-ups yet"}.
          {deeper.closesAt ? ` It closes by itself at ${time(deeper.closesAt)} if nobody asks anything.` : ""}
        </p>
        <p className="hint">Use &ldquo;Go deeper&rdquo; on any section to pay its specialist for more. When you are happy with the brief, finalise it: the Budget closes and unspent USDC returns.</p>
        {step === "confirm" ? (
          <p>
            <strong>Finalise and close the Budget?</strong> No more paid follow-ups on it after this.{" "}
            <button type="button" className="btn btn-small btn-primary" onClick={() => post("finalise")}>Finalise</button>{" "}
            <button type="button" className="btn btn-small" onClick={() => setStep("idle")}>Cancel</button>
          </p>
        ) : (
          <button type="button" className="btn btn-small btn-primary" disabled={step === "busy"} onClick={() => setStep("confirm")}>{step === "busy" ? "Closing…" : "Finalise the brief"}</button>
        )}
        {msg && <p className="error small" role="status">{msg}</p>}
      </section>
    );
  }
  const how = deeper?.status === "finalised" ? "finalised" : deeper?.status === "auto-closed" ? "closed by itself after an hour with no question" : deeper?.status === "close-failed" ? "could not be closed yet; it is retried by itself, or press Finalise again" : "closed";
  return (
    <section className="card deeper-budget" aria-label="Go deeper budget">
      <p>
        <strong>Brief {deeper ? how : "closed"}.</strong>{" "}
        {asked ? `${asked} paid follow-up${asked === 1 ? "" : "s"} on record. ` : ""}
        Go deeper still reads everything stored with this brief for free. To pay a specialist for more, open a new Budget.
      </p>
      {deeper?.status === "close-failed" && (
        <p>
          <button type="button" className="btn btn-small btn-primary" disabled={step === "busy"} onClick={() => post("finalise")}>Try closing it again</button>
        </p>
      )}
      {deeper?.status !== "close-failed" && <><button type="button" className="btn btn-small" disabled={step === "busy"} onClick={() => post("budget")}>{step === "busy" ? "Opening…" : "Open a budget to go deeper"}</button>{" "}
      <span className="hint">Locks devnet USDC like a paid run and counts toward today&apos;s paid-run limit.</span></>}
      {msg && <p className="error small" role="status">{msg}</p>}
    </section>
  );
}
