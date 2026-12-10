"use client";
/**
 * Ask the brief (#82): a research concierge that answers questions about this brief
 * with UI composed from the due-diligence catalog, delivered as A2UI 1.0 messages.
 */
import { useEffect, useRef, useState } from "react";
import type { ConciergeAnswer } from "../src/a2ui/concierge.ts";
import { SUGGESTED } from "../src/a2ui/concierge.ts";
import type { BriefView } from "../src/view.ts";
import { A2uiSurface } from "./A2uiSurface.tsx";
import "./concierge.css";

type Turn = { question: string; answer?: ConciergeAnswer; error?: string };

/** What the server does for each question, in order (lib/server/concierge.ts). */
const STEPS = ["Reading the brief's evidence", "Composing from the catalog", "Checking every figure"];

/**
 * The working state while an answer is pending (#136): a sweeping bar, a placeholder where the
 * answer will draw, and the seconds elapsed. With reduced motion only the seconds change.
 */
function Pending() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="pending" role="status">
      <div className="pending-head">
        <span className="pending-dots" aria-hidden="true"><i /><i /><i /></span>
        <strong>Composing an answer</strong>
        <span className="pending-time" aria-hidden="true">{seconds} s</span>
      </div>
      <div className="pending-bar" aria-hidden="true"><span /></div>
      <ol className="pending-steps" aria-hidden="true">
        {STEPS.map((s, i) => <li key={s} style={{ animationDelay: `${i * 1.2}s` }}>{s}</li>)}
      </ol>
      <div className="pending-skeleton" aria-hidden="true"><span /><span /><span /></div>
      {seconds >= 20 && <p className="pending-slow">Still working. Free models can be slow; if it runs out of time, a rule-based answer follows.</p>}
    </div>
  );
}

export function Concierge({ view, target }: { view: BriefView; target: { recorded: string } | { run: string } }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [turns]);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setBusy(true);
    setText("");
    setTurns((t) => [...t, { question }]);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, ...target }) });
      const body = (await res.json()) as ConciergeAnswer & { error?: string };
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? (res.ok ? { question, answer: body } : { question, error: body.error ?? `HTTP ${res.status}` }) : x)));
    } catch (e) {
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { question, error: e instanceof Error ? e.message : String(e) } : x)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" ref={launcher} className="concierge-launch" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <span className="concierge-glyph" aria-hidden="true">?</span>
        <span><small>Research concierge</small><strong>Ask the brief</strong></span>
      </button>
      <dialog ref={dialog} className="concierge" aria-labelledby="concierge-title" onClose={() => launcher.current?.focus()}>
        <div className="concierge-head">
          <div>
            <span className="kicker">Research concierge · A2UI 1.0</span>
            <h2 id="concierge-title">Ask about {view.asset.name}</h2>
            <p className="muted small">Answers are drawn from this brief's catalog of components. Every figure comes from the brief's CoinGecko evidence; the server checks each answer before it is drawn.</p>
          </div>
          <button type="button" className="concierge-close" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
        </div>
        <div className="concierge-thread" role="log" aria-live="polite">
          {turns.length === 0 && <p className="muted">Try one of these, or ask your own.</p>}
          {turns.map((t, i) => (
            <div key={i} className="turn">
              <p className="turn-q"><b>You</b> {t.question}</p>
              {!t.answer && !t.error && <Pending />}
              {t.error && <p className="unverified">Could not answer: {t.error}</p>}
              {t.answer && (
                <div className="turn-a">
                  <p className="turn-source">
                    {t.answer.declined
                      ? <>Not answered · outside this brief's evidence{t.answer.source === "model" ? <> · judged by <span className="mono">{t.answer.model}</span></> : " · scope check"}</>
                      : t.answer.source === "model"
                        ? <>Composed by <span className="mono">{t.answer.model}</span> · passed the catalog and claim checks</>
                        : <>Rule-based answer{t.answer.fallbackReason ? ` · ${t.answer.fallbackReason}` : ""}</>}
                  </p>
                  <div className={t.answer.declined ? "turn-declined" : undefined}><A2uiSurface messages={t.answer.messages} /></div>
                  {t.answer.followUps?.length ? (
                    <div className="turn-followups" aria-label="Questions this brief can answer">
                      {t.answer.followUps.map((f) => <button type="button" key={f} onClick={() => ask(f)} disabled={busy}>{f}</button>)}
                    </div>
                  ) : null}
                  <details className="a2-raw">
                    <summary>View A2UI messages ({t.answer.messages.length})</summary>
                    <pre>{t.answer.messages.map((m) => JSON.stringify(m)).join("\n")}</pre>
                  </details>
                </div>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>
        <div className="concierge-suggest">
          {SUGGESTED.map((s) => <button type="button" key={s} onClick={() => ask(s)} disabled={busy}>{s}</button>)}
        </div>
        <form className="concierge-ask" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
          <label htmlFor="concierge-q" className="sr-only">Your question</label>
          <input id="concierge-q" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about this brief…" maxLength={300} autoComplete="off" />
          <button type="submit" className="go" disabled={busy || !text.trim()}>Ask</button>
        </form>
      </dialog>
    </>
  );
}
