"use client";
/**
 * Renders an A2UI 1.0 surface built from the due-diligence catalog (#82).
 * Components read their values only from the surface's data model, through "@path".
 */
import { useMemo, useState } from "react";
import type { Answer } from "../src/answers.ts";
import { METADATA_EXTENSION, type A2uiMessage, type Bound, type Component, type DataModel } from "../src/a2ui/catalog.ts";
import type { BriefView, ViewObservation } from "../src/view.ts";
import { proseParts } from "../lib/client/prose.ts";
import { ChargeStep, ObservationCard, STATUS_LABEL, sourceName } from "./BriefView.tsx";

type Model = Partial<DataModel>;

function at(model: Model, b: Bound | undefined): unknown {
  if (!b) return undefined;
  let cur: unknown = model;
  for (const k of b["@path"].slice(1).split("/")) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

export function surfaceOf(messages: A2uiMessage[]): { id: string; components: Map<string, Component>; model: Model; metadata: Record<string, unknown> } | null {
  let id = "";
  let metadata: Record<string, unknown> = {};
  const components = new Map<string, Component>();
  let model: Model = {};
  for (const m of messages) {
    if ("createSurface" in m) { id = m.createSurface.surfaceId; metadata = (m.createSurface.metadata?.extensions?.[METADATA_EXTENSION] as Record<string, unknown> | undefined) ?? {}; }
    else if ("updateComponents" in m && m.updateComponents.surfaceId === id) for (const c of m.updateComponents.components) components.set(c.id, c);
    else if ("updateDataModel" in m && m.updateDataModel.surfaceId === id && m.updateDataModel.path === "/") model = m.updateDataModel.value as Model;
  }
  return id && components.has("root") ? { id, components, model, metadata } : null;
}

function Cite({ o, id, open, onToggle }: { o?: ViewObservation; id: string; open: boolean; onToggle: (id: string) => void }) {
  return (
    <button type="button" className={`cite${open ? " cite-open" : ""}`} title={o ? `${id}: ${o.exact} · ${sourceName(o)}` : id} onClick={() => onToggle(id)} aria-expanded={open}>
      {id}
    </button>
  );
}

function Verdict({ a, obs, opened, toggle }: { a: Answer; obs: Record<string, ViewObservation>; opened: Set<string>; toggle: (id: string) => void }) {
  return (
    <article className={`answer answer-${a.status}`}>
      <div className="answer-top"><span className={`status status-${a.status}`}>{STATUS_LABEL[a.status]}</span><h3>{a.question}</h3></div>
      <p className="headline">{a.headline}</p>
      <ul>
        {a.points.map((pt, i) => (
          <li key={i} className={pt.flag ? "flag" : ""}>{pt.text} {pt.ids.map((id) => <Cite key={id} id={id} o={obs[id]} open={opened.has(id)} onToggle={toggle} />)}</li>
        ))}
      </ul>
    </article>
  );
}

export function A2uiSurface({ messages }: { messages: A2uiMessage[] }) {
  const surface = useMemo(() => surfaceOf(messages), [messages]);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  if (!surface) return <p className="unverified">This answer could not be drawn.</p>;
  const { components, model } = surface;
  const obs = (model.observations ?? {}) as Record<string, ViewObservation>;
  const toggle = (id: string) => setOpened((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const render = (id: string, depth = 0): React.ReactNode => {
    const c = components.get(id);
    if (!c || depth > 6) return null;
    switch (c.component) {
      case "Column":
        return <div key={id} className="a2-col">{c.children.map((ch) => render(ch, depth + 1))}</div>;
      case "Text":
        return (
          <p key={id} className={c.variant === "caption" ? "a2-caption" : "a2-text"}>
            {proseParts(c.text, (x) => obs[x]?.readable).map((p, k) => ("text" in p ? <span key={k}>{p.text}</span> : obs[p.id] ? <Cite key={k} id={p.id} o={obs[p.id]} open={opened.has(p.id)} onToggle={toggle} /> : <span key={k} className="mono">[{p.id}]</span>))}
          </p>
        );
      case "VerdictCard": {
        const a = at(model, c.answer) as Answer | undefined;
        return a ? <Verdict key={id} a={a} obs={obs} opened={opened} toggle={toggle} /> : null;
      }
      case "FigureTiles":
        return (
          <div key={id} className="tiles a2-tiles">
            {c.items.map((b) => at(model, b) as ViewObservation | undefined).filter(Boolean).map((o) => (
              <button type="button" key={o!.id} className="tile a2-tile" onClick={() => toggle(o!.id)} aria-expanded={opened.has(o!.id)}>
                <span className="kicker">{o!.metric.replace(/_/g, " ")}</span>
                <strong>{o!.readable}</strong>
                <span className="a2-src">{o!.id} · {sourceName(o!)}</span>
              </button>
            ))}
          </div>
        );
      case "CitationList":
        return (
          <ul key={id} className="a2-cites">
            {c.items.map((b) => at(model, b) as ViewObservation | undefined).filter(Boolean).map((o) => (
              <li key={o!.id}><Cite id={o!.id} o={o} open={opened.has(o!.id)} onToggle={toggle} /> {o!.metric.replace(/_/g, " ")} <b>{o!.readable}</b> <span className="muted">· {sourceName(o!)}</span></li>
            ))}
          </ul>
        );
      case "ObservationPanel": {
        const o = at(model, c.observation) as ViewObservation | undefined;
        return o ? <ObservationCard key={id} o={o} /> : null;
      }
      case "PaymentSteps": {
        const p = at(model, c.payments) as BriefView["payments"];
        if (!p) return null;
        return (
          <div key={id} className="tablewrap">
            <table className="steps">
              <thead><tr><th scope="col">Specialist</th><th scope="col">Tokens</th><th scope="col">Receipt</th><th scope="col">Charged</th></tr></thead>
              <tbody>{p.charges.map((ch, i) => <ChargeStep key={i} c={ch} budget={p.budget} cluster={p.cluster} />)}</tbody>
            </table>
          </div>
        );
      }
      case "CostSummary": {
        const cost = at(model, c.cost) as BriefView["cost"] | undefined;
        const chk = at(model, c.checker) as BriefView["checker"] | undefined;
        if (!cost || !chk) return null;
        return (
          <div key={id} className="tiles a2-tiles">
            <div className="tile"><span className="kicker">Total cost</span><strong>{cost.totalUsdc} <small>USDC</small></strong></div>
            <div className="tile"><span className="kicker">Specialists</span><strong>{cost.specialistsUsdc} <small>USDC</small></strong></div>
            <div className="tile"><span className="kicker">Claim checker</span><strong>{chk.passed} passed{chk.withheld ? ` / ${chk.withheld} withheld` : ""}</strong></div>
          </div>
        );
      }
    }
  };

  return (
    <div className="a2-surface brief2" data-surface={surface.id}>
      {render("root")}
      {[...opened].filter((x) => obs[x]).map((x) => <ObservationCard key={x} o={obs[x]!} />)}
    </div>
  );
}
