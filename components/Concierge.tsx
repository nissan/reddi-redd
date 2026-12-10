"use client";
/**
 * Go deeper (#136): a "Go deeper" button on each answer card and specialist section of the
 * brief. It opens a popover that asks one preset question per specialist, answered from the
 * stored run with UI composed from the due-diligence catalog and delivered as A2UI 1.0
 * messages (#82). No free text: every question is one the brief is known to answer well.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConciergeAnswer } from "../src/a2ui/concierge.ts";
import { DEEPER } from "../src/a2ui/concierge.ts";
import type { BriefView } from "../src/view.ts";
import { A2uiSurface } from "./A2uiSurface.tsx";
import "./concierge.css";

type Role = (typeof DEEPER)[number]["role"];
type Result = { answer?: ConciergeAnswer; error?: string };

/** What the server does for each request, in order (lib/server/concierge.ts). */
const STEPS = ["Reading the stored run", "Composing from the catalog", "Checking every figure"];

/**
 * The working state while an answer is pending: a sweeping bar, a placeholder where the answer
 * will draw, and the seconds elapsed. With reduced motion only the seconds change.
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
      {seconds >= 20 && <p className="pending-slow">Still working. The server is slower than usual.</p>}
    </div>
  );
}

/**
 * Put a "Go deeper" button on each answer card and specialist section the brief package draws.
 * The package renders them in view order without role attributes, so the role comes from the
 * position; buttons are re-added if the brief re-renders (for example when its visuals arrive).
 */
function useDeeperButtons(view: BriefView, open: (role: Role) => void) {
  useEffect(() => {
    const roles = new Set<string>(DEEPER.map((d) => d.role));
    const place = () => {
      const brief = document.querySelector(".brief2");
      if (!brief) return;
      const targets: Array<[Element, string]> = [];
      brief.querySelectorAll(":scope .answers > article.answer").forEach((el, i) => targets.push([el, view.answers[i]?.key ?? ""]));
      brief.querySelectorAll(":scope > section.specialist").forEach((el, i) => targets.push([el, view.sections[i]?.role ?? ""]));
      for (const [el, role] of targets) {
        if (!roles.has(role) || el.querySelector(":scope > .go-deeper")) continue;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "go-deeper";
        b.dataset.role = role;
        const title = view.sections.find((s) => s.role === role)?.title ?? role;
        b.setAttribute("aria-haspopup", "dialog");
        b.setAttribute("aria-label", `Go deeper on ${title}`);
        b.innerHTML = `<span aria-hidden="true">↳</span> Go deeper`;
        el.appendChild(b);
      }
    };
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.(".go-deeper") as HTMLElement | null;
      if (b?.dataset.role && roles.has(b.dataset.role)) open(b.dataset.role as Role);
    };
    place();
    const obs = new MutationObserver(place);
    obs.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", onClick);
    return () => {
      obs.disconnect();
      document.removeEventListener("click", onClick);
      document.querySelectorAll(".go-deeper").forEach((b) => b.remove());
    };
  }, [view, open]);
}

export function Concierge({ view, target }: { view: BriefView; target: { recorded: string } | { run: string } }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [results, setResults] = useState<Partial<Record<Role, Result>>>({});
  const inFlight = useRef(new Set<Role>());

  const fetchRole = useCallback(async (r: Role) => {
    if (inFlight.current.has(r)) return;
    inFlight.current.add(r);
    const question = DEEPER.find((d) => d.role === r)!.question;
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, ...target }) });
      const body = (await res.json()) as ConciergeAnswer & { error?: string };
      setResults((x) => ({ ...x, [r]: res.ok ? { answer: body } : { error: body.error ?? `HTTP ${res.status}` } }));
    } catch (e) {
      setResults((x) => ({ ...x, [r]: { error: e instanceof Error ? e.message : String(e) } }));
    } finally {
      inFlight.current.delete(r);
    }
  }, [target]);

  const open = useCallback((r: Role) => {
    opener.current = document.activeElement as HTMLElement | null;
    setRole(r);
    setResults((x) => {
      if (!x[r] || x[r]!.error) void fetchRole(r);
      return x[r]?.error ? { ...x, [r]: undefined } : x;
    });
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [fetchRole]);

  useDeeperButtons(view, open);

  const roles = DEEPER.filter((d) => view.sections.some((s) => s.role === d.role));
  const title = (r: Role) => view.sections.find((s) => s.role === r)?.title ?? r;
  const result = role ? results[role] : undefined;

  return (
    <dialog ref={dialog} className="concierge" aria-labelledby="concierge-title" onClose={() => opener.current?.focus()}>
      <div className="concierge-head">
        <div>
          <span className="kicker">Go deeper · A2UI 1.0</span>
          <h2 id="concierge-title">{role === "post-quantum" ? `${title(role)}, in full` : role ? `${title(role)} specialist, in full` : "Go deeper"}</h2>
          <p className="muted small">{role === "post-quantum"
            ? "Every control key the run traced, the post-quantum verifiers it checked, the issuer's and the network's plans and what CoinGecko News says, read from the stored run. No specialist is hired again."
            : "Everything this specialist wrote and every figure it was given, read from the stored run and drawn from the brief's catalog of components. No specialist is hired again."}</p>
        </div>
        <button type="button" className="concierge-close" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
      </div>
      <div className="concierge-thread" aria-live="polite">
        {role && !result && <Pending />}
        {result?.error && <p className="unverified">Could not load this: {result.error}</p>}
        {result?.answer && (
          <div className="turn-a">
            <A2uiSurface messages={result.answer.messages} />
            <details className="a2-raw">
              <summary>View A2UI messages ({result.answer.messages.length})</summary>
              <pre>{result.answer.messages.map((m) => JSON.stringify(m)).join("\n")}</pre>
            </details>
          </div>
        )}
      </div>
      <div className="concierge-suggest concierge-deeper" aria-label="Go deeper on another specialist">
        <span className="muted small">Go deeper on:</span>
        {roles.map((d) => (
          <button type="button" key={d.role} className={d.role === role ? "on" : undefined} aria-pressed={d.role === role} onClick={() => open(d.role)}>{title(d.role)}</button>
        ))}
      </div>
    </dialog>
  );
}
