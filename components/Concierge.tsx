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
import type { KeyExposureView } from "../src/view.ts";
import { PqVisuals } from "./PqVisuals.tsx";
import type { BriefView } from "../src/view.ts";
import type { DeeperPublic } from "../src/deeper.ts";
import { A2uiSurface } from "./A2uiSurface.tsx";
import { useVizMode, VizToggle } from "./VizToggle.tsx";
import "./concierge.css";

type Role = (typeof DEEPER)[number]["role"];
type Result = { answer?: ConciergeAnswer; error?: string };

/** What the server does for each request, in order (lib/server/concierge.ts). */
const STEPS = ["Reading the stored run", "Composing from the catalog", "Checking every figure"];

/**
 * The working state while an answer is pending: a sweeping bar, a placeholder where the answer
 * will draw, and the seconds elapsed. With reduced motion only the seconds change.
 */
const PAID_STEPS = ["Paying from this brief's Budget", "The specialist reads its evidence again", "Checking every new sentence"];

function Pending({ title = "Composing an answer", steps = STEPS, slowAfter = 20, slow = "Still working. The server is slower than usual." }: { title?: string; steps?: string[]; slowAfter?: number; slow?: string } = {}) {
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
        <strong>{title}</strong>
        <span className="pending-time" aria-hidden="true">{seconds} s</span>
      </div>
      <div className="pending-bar" aria-hidden="true"><span /></div>
      <ol className="pending-steps" aria-hidden="true">
        {steps.map((s, i) => <li key={s} style={{ animationDelay: `${i * 1.2}s` }}>{s}</li>)}
      </ol>
      <div className="pending-skeleton" aria-hidden="true"><span /><span /><span /></div>
      {seconds >= slowAfter && <p className="pending-slow">{slow}</p>}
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

/**
 * Paid Go deeper (#144): while this brief's Budget is open, ask the section's specialist for new
 * findings, paid from it. Two steps so nothing is paid by one stray tap; the cost shown is an
 * estimate from the specialist's first call, the receipt says what was charged.
 */
function PaidAsk({ runId, role, deeper, onAsked, onChanged }: { runId: string; role: Role; deeper: DeeperPublic; onAsked: () => void; onChanged: () => void }) {
  const [step, setStep] = useState<"idle" | "confirm" | "asking">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setStep("idle"); setMsg(null); }, [role]);
  const who = role === "post-quantum" ? "Safety" : role[0]!.toUpperCase() + role.slice(1);
  const estimate = deeper.estimates[role];
  const ask = async () => {
    setStep("asking");
    setMsg(null);
    try {
      const res = await fetch(`/api/runs/${runId}/deeper`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: role }) });
      const body = (await res.json()) as { error?: string; failure?: string; costUsdc?: string; passed?: number; withheld?: number; receiptVerified?: boolean };
      if (!res.ok) setMsg(body.error ?? `HTTP ${res.status}`);
      else if (body.failure) setMsg(`${body.failure}.`);
      else setMsg(`Paid ${body.costUsdc} USDC${body.receiptVerified ? " against a verified receipt" : ""}: ${body.passed} new finding${body.passed === 1 ? "" : "s"} passed the checks${body.withheld ? `, ${body.withheld} withheld` : ""}. They are below.`);
      onAsked();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setStep("idle");
      onChanged();
    }
  };
  if (deeper.status !== "open") return null;
  if (step === "asking") return <Pending title={`Asking the ${who} specialist to go deeper`} steps={PAID_STEPS} slowAfter={45} slow="Free devnet models can take a few minutes to answer. Keep this open; the answer is stored with the brief either way." />;
  return (
    <div className="paid-ask" role="group" aria-label="Paid follow-up">
      {step === "idle" ? (
        <>
          <p className="small">Want more than the stored run? Ask the {who} specialist for new findings on this, paid from this brief&apos;s open Budget{estimate ? `, about ${estimate} devnet USDC` : ""}.</p>
          <button type="button" className="btn btn-small btn-primary" onClick={() => setStep("confirm")}>Ask the {who} specialist for more</button>
        </>
      ) : (
        <>
          <p className="small"><strong>Pay{estimate ? ` about ${estimate} devnet USDC` : ""} from the Budget and ask?</strong> You are charged only for what the specialist uses, against a signed receipt. A call the specialist does not answer is not charged; an answer that cannot be used is still charged.</p>
          <button type="button" className="btn btn-small btn-primary" onClick={ask}>Pay and ask</button>{" "}
          <button type="button" className="btn btn-small" onClick={() => setStep("idle")}>Cancel</button>
        </>
      )}
      {msg && <p className="small paid-ask-msg" role="status">{msg}</p>}
    </div>
  );
}

export function Concierge({ view, target, deeper, onChanged, keyExposure }: { view: BriefView; target: { recorded: string } | { run: string }; deeper?: DeeperPublic | null; onChanged?: () => void; keyExposure?: KeyExposureView | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useVizMode();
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
    <dialog
      ref={dialog}
      className="concierge"
      aria-labelledby="concierge-title"
      onClose={() => opener.current?.focus()}
      // A click on the backdrop lands on the dialog element itself, outside its box: close then (#151).
      onClick={(e) => {
        if (e.target !== dialog.current) return;
        const r = dialog.current.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.current.close();
      }}
    >
      <div className="concierge-head">
        <div>
          <span className="kicker">Go deeper · A2UI 1.0</span>
          <h2 id="concierge-title">{role === "post-quantum" ? `${title(role)}, in full` : role ? `${title(role)} specialist, in full` : "Go deeper"}</h2>
          <p className="muted small">{role === "post-quantum"
            ? `Every control key the run traced, the post-quantum verifiers it checked, the issuer's and the network's plans and what CoinGecko News says, read from the stored run.${deeper?.status === "open" ? " This brief's Budget is still open, so you can also pay the Safety specialist for more." : " No specialist is hired again."}`
            : `Everything this specialist wrote and every figure it was given, read from the stored run and drawn from the brief's catalog of components.${deeper?.status === "open" ? " This brief's Budget is still open, so you can also pay the specialist for more." : " No specialist is hired again."}`}</p>
          <VizToggle mode={mode} onChange={setMode} label="How this answer's visuals are drawn" />
        </div>
        <button type="button" className="concierge-close" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
      </div>
      <div className="concierge-thread" aria-live="polite">
        {role && "run" in target && deeper && (
          <PaidAsk runId={target.run} role={role} deeper={deeper} onChanged={() => onChanged?.()} onAsked={() => { setResults((x) => ({ ...x, [role]: undefined })); void fetchRole(role); }} />
        )}
        {role && !result && <Pending />}
        {result?.error && <p className="unverified">Could not load this: {result.error}</p>}
        {result?.answer && (
          <div className="turn-a">
            <A2uiSurface messages={result.answer.messages} mode={mode} />
            {role === "post-quantum" && keyExposure && (
              // The key map, signatures-to-forge and timeline are not catalog components yet, so the app
              // draws them from the same stored trace, beside the A2UI answer (#151).
              <section className="concierge-pq" aria-label="Key map and timeline">
                <h3>Who holds each control, and the plans</h3>
                <p className="muted small">Drawn by the app from the same stored trace, beside the A2UI answer above.</p>
                <PqVisuals data={keyExposure} />
              </section>
            )}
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
