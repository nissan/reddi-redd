/**
 * A finished brief as A2UI 1.0 messages for an outside host (#77).
 *
 * Two layouts of the same stored brief:
 * - our catalog (VerdictCard, FigureTiles, PaymentSteps, CostSummary from catalog.ts), for a host
 *   that trusts it;
 * - the A2UI basic catalog (Column, Card, Text, Button), which every 1.0 renderer ships, for a
 *   host that has never heard of us.
 *
 * Either way no component carries a figure. Every value is a {"@path"} binding into a data model
 * built here from the stored brief's view, which is built from the evidence the claim checker
 * passed. Before anything leaves the server the messages run through the official A2UI core
 * (@a2ui/web_core MessageProcessor, strict validation); a view it refuses is not sent.
 */
import { MessageProcessor, STRICT_VALIDATION, basicCatalog, type CatalogApi } from "@a2ui/web_core/v1_0";
import type { BriefView } from "../view.ts";
import { dataModelOf, METADATA_EXTENSION, toMessages, validate, type A2uiMessage, type Component } from "./catalog.ts";
import { BASIC_CATALOG_ID, CATALOG_ID, loadedCatalog } from "./export.ts";

export type Messages = Array<Record<string, unknown>>;
export type Built = { ok: true; catalogId: string; messages: Messages } | { ok: false; catalogId: string; reasons: string[] };

const STATUS: Record<string, string> = { clear: "Clear", caution: "Caution", unknown: "Not enough evidence" };

/** Observation ids the three answers rest on, flagged points first, at most four. */
function keyFigures(view: BriefView): string[] {
  const points = view.answers.flatMap((a) => a.points);
  const ordered = [...points.filter((p) => p.flag), ...points.filter((p) => !p.flag)];
  const ids: string[] = [];
  for (const p of ordered) for (const id of p.ids) if (view.observations[id] && !ids.includes(id)) ids.push(id);
  return ids.slice(0, 4);
}

/** The view in our own catalog's components. */
export function ownComponents(view: BriefView): Component[] {
  const children: string[] = ["intro"];
  const out: Component[] = [
    { id: "intro", component: "Text", variant: "caption", text: "Checked due-diligence brief. Each figure is bound to a CoinGecko observation the claim checker passed." },
  ];
  for (const a of view.answers) {
    out.push({ id: `verdict_${a.key}`, component: "VerdictCard", answer: { "@path": `/answers/${a.key}` } });
    children.push(`verdict_${a.key}`);
  }
  const figures = keyFigures(view);
  if (figures.length) {
    out.push({ id: "figures", component: "FigureTiles", items: figures.map((id) => ({ "@path": `/observations/${id}` })) });
    children.push("figures");
  }
  if (view.payments) {
    out.push({ id: "payments", component: "PaymentSteps", payments: { "@path": "/payments" } });
    children.push("payments");
  }
  out.push({ id: "cost", component: "CostSummary", cost: { "@path": "/cost" }, checker: { "@path": "/checker" } });
  children.push("cost");
  return [{ id: "root", component: "Column", children }, ...out];
}

/** Lines the basic catalog shows, all derived from the stored view; nothing is typed in by an agent. */
export function basicDataModel(view: BriefView) {
  const obs = (id: string) => {
    const o = view.observations[id]!;
    // The readable value already carries its unit ($, %); the metric name is made readable, not changed.
    const metric = o.metric.replace(/_/g, " ").replace(/^./, (ch) => ch.toUpperCase());
    return `${metric}: ${o.readable} [${id}]`;
  };
  const p = view.payments;
  return {
    title: `${view.asset.name} (${view.asset.symbol})${view.synthetic ? ", synthetic token" : ""}`,
    answers: Object.fromEntries(
      view.answers.map((a) => [a.key, { question: a.question, status: `${STATUS[a.status] ?? a.status}: ${a.headline}`, points: a.points.map((pt) => ({ text: pt.ids.length ? `${pt.text} [${pt.ids.join(", ")}]` : pt.text })) }]),
    ),
    figures: keyFigures(view).map(obs),
    payments: (p?.charges ?? []).map((c) => `${c.role.replace(/^./, (ch) => ch.toUpperCase())} specialist: ${c.costUsdc} ${p?.currency ?? "USDC"}, receipt ${c.serverVerified ? "verified by the server" : "not verified"}`),
    cost: `Specialists ${view.cost.specialistsUsdc} USDC, data ${view.cost.dataUsdc} USDC, total ${view.cost.totalUsdc} USDC. Claim checker: ${view.checker.passed} passed, ${view.checker.withheld} withheld.`,
    ...(p ? { explorer: `https://explorer.solana.com/address/${p.budget}${p.cluster ? `?cluster=${p.cluster}` : ""}` } : {}),
  };
}

/** The view in A2UI basic catalog components, every Text bound to basicDataModel(). */
export function basicComponents(view: BriefView): Messages {
  const model = basicDataModel(view);
  const c: Messages = [];
  const root: string[] = ["title"];
  c.push({ id: "title", component: "Text", variant: "body", text: { "@path": "/title" } });
  for (const a of view.answers) {
    const k = a.key;
    const inner = [`q_${k}`, `s_${k}`, ...a.points.map((_, i) => `p_${k}_${i}`)];
    c.push({ id: `card_${k}`, component: "Card", child: `col_${k}` });
    c.push({ id: `col_${k}`, component: "Column", children: inner });
    c.push({ id: `q_${k}`, component: "Text", variant: "caption", text: { "@path": `/answers/${k}/question` } });
    c.push({ id: `s_${k}`, component: "Text", variant: "body", text: { "@path": `/answers/${k}/status` } });
    a.points.forEach((_, i) => c.push({ id: `p_${k}_${i}`, component: "Text", variant: "caption", text: { "@path": `/answers/${k}/points/${i}/text` } }));
    root.push(`card_${k}`);
  }
  model.figures.forEach((_, i) => {
    c.push({ id: `fig_${i}`, component: "Text", variant: "body", text: { "@path": `/figures/${i}` } });
    root.push(`fig_${i}`);
  });
  model.payments.forEach((_, i) => {
    c.push({ id: `pay_${i}`, component: "Text", variant: "caption", text: { "@path": `/payments/${i}` } });
    root.push(`pay_${i}`);
  });
  c.push({ id: "cost", component: "Text", variant: "caption", text: { "@path": "/cost" } });
  root.push("cost");
  if (model.explorer) {
    // openUrl requires a user gesture in every A2UI 1.0 renderer; the button is that gesture.
    c.push({ id: "explorer_label", component: "Text", text: "Open the payment Budget in Solana Explorer" });
    c.push({ id: "explorer", component: "Button", child: "explorer_label", action: { functionCall: { "@call": "openUrl", args: { url: { "@path": "/explorer" } } } } });
    root.push("explorer");
  }
  return [{ id: "root", component: "Column", children: root }, ...c];
}

/** Run messages through the official A2UI 1.0 core with strict validation; returns its errors. */
export function conformanceErrors(catalog: CatalogApi, messages: Messages): string[] {
  const p = new MessageProcessor([catalog as never], undefined, { validationConfig: STRICT_VALIDATION });
  const errors = p.processMessagesWithErrors(messages);
  return errors.map((e) => {
    const err = (e as { error?: { code?: string; message?: string } }).error;
    return `${err?.code ?? "ERROR"}: ${err?.message ?? JSON.stringify(e)}`;
  });
}

/** Build and check the messages for one stored brief in the chosen catalog. `metadata` goes under createSurface.metadata.extensions.reddi_redd. */
export function briefMessages(view: BriefView, catalogId: string, surfaceId: string, metadata: Record<string, unknown> = {}): Built {
  if (catalogId === CATALOG_ID) {
    const model = dataModelOf(view);
    const checked = validate(ownComponents(view), model);
    if (!checked.ok) return { ok: false, catalogId, reasons: checked.reasons };
    const messages = toMessages(surfaceId, checked.components, model, metadata) as A2uiMessage[] as unknown as Messages;
    const errors = conformanceErrors(loadedCatalog(), messages);
    return errors.length ? { ok: false, catalogId, reasons: errors } : { ok: true, catalogId, messages };
  }
  if (catalogId === BASIC_CATALOG_ID) {
    const messages: Messages = [
      { version: "1.0", createSurface: { surfaceId, catalogId, ...(Object.keys(metadata).length ? { metadata: { extensions: { [METADATA_EXTENSION]: metadata } } } : {}) } },
      { version: "1.0", updateComponents: { surfaceId, components: basicComponents(view) } },
      { version: "1.0", updateDataModel: { surfaceId, path: "/", value: basicDataModel(view) } },
    ];
    const errors = conformanceErrors(basicCatalog as unknown as CatalogApi, messages);
    return errors.length ? { ok: false, catalogId, reasons: errors } : { ok: true, catalogId, messages };
  }
  return { ok: false, catalogId, reasons: [`no layout for catalog ${catalogId}`] };
}

/**
 * The compact due-diligence card another app shows for a token (GapWatch #65): the three answers,
 * up to four key figures and the observations the answers cite. No payments or cost.
 */
export function cardComponents(view: BriefView): Component[] {
  const children = ["intro"];
  const out: Component[] = [{ id: "intro", component: "Text", variant: "caption", text: "Reddi-REDD due diligence. Each figure is bound to a CoinGecko observation the claim checker passed." }];
  for (const a of view.answers) {
    out.push({ id: `verdict_${a.key}`, component: "VerdictCard", answer: { "@path": `/answers/${a.key}` } });
    children.push(`verdict_${a.key}`);
  }
  const figures = keyFigures(view);
  if (figures.length) {
    out.push({ id: "figures", component: "FigureTiles", items: figures.map((id) => ({ "@path": `/observations/${id}` })) });
    children.push("figures");
  }
  const cited = [...new Set(view.answers.flatMap((a) => a.points.flatMap((p) => p.ids)))].filter((id) => view.observations[id]).slice(0, 12);
  if (cited.length) {
    out.push({ id: "sources", component: "CitationList", items: cited.map((id) => ({ "@path": `/observations/${id}` })) });
    children.push("sources");
  }
  return [{ id: "root", component: "Column", children }, ...out];
}

/** The card as checked A2UI 1.0 messages in our catalog (same checks as briefMessages). */
export function cardMessages(view: BriefView, surfaceId: string, metadata: Record<string, unknown> = {}): Built {
  const model = dataModelOf(view);
  const checked = validate(cardComponents(view), model);
  if (!checked.ok) return { ok: false, catalogId: CATALOG_ID, reasons: checked.reasons };
  const messages = toMessages(surfaceId, checked.components, model, metadata) as unknown as Messages;
  const errors = conformanceErrors(loadedCatalog(), messages);
  return errors.length ? { ok: false, catalogId: CATALOG_ID, reasons: errors } : { ok: true, catalogId: CATALOG_ID, messages };
}
