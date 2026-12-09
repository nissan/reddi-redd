/**
 * Unattended and agent-callable briefs (issue #60, REDD-029).
 *
 * Pure pieces shared by the HTTP endpoint (`/api/brief`), the MCP endpoint
 * (`/api/mcp`) and the one-link run on the home page: request parsing, the
 * unattended spending cap, and the JSON shape of a finished brief.
 */
import type { Brief } from "./brief.ts";
import { citedIds } from "./claims.ts";
import type { Observation } from "./evidence/types.ts";
import { formatUsdc } from "./tariff.ts";

export const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type AgentMode = "live" | "fixture";

export type AgentRequest =
  | { kind: "mint"; mode: AgentMode; mint: string; maxUsdc?: number; waitSeconds: number }
  | { kind: "name"; mode: AgentMode; query: string };

/** The longest an HTTP caller can hold the request open; Vercel's limit for the route is 300 s. */
export const MAX_WAIT_SECONDS = 240;

/**
 * Read an agent's request. A mint goes straight to the plan; anything else is a
 * name, which never hires an agent because names collide (the caller must pick a mint).
 */
export function parseAgentRequest(input: unknown): { ok: true; req: AgentRequest } | { ok: false; error: string } {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const m = String(b.mode ?? "live").toLowerCase();
  if (!["live", "fixture", "synthetic"].includes(m)) return { ok: false, error: "mode must be live or synthetic" };
  const mode: AgentMode = m === "live" ? "live" : "fixture";
  const mint = typeof b.mint === "string" ? b.mint.trim() : "";
  const query = typeof b.query === "string" ? b.query.trim().slice(0, 80) : "";
  if (mint) {
    if (!MINT.test(mint)) return { ok: false, error: "mint is not a Solana address" };
    let maxUsdc: number | undefined;
    const rawMax = b.max_usdc ?? b.maxUsdc;
    if (rawMax !== undefined) {
      maxUsdc = Number(rawMax);
      if (!Number.isFinite(maxUsdc) || maxUsdc < 0) return { ok: false, error: "max_usdc must be a non-negative number" };
    }
    const rawWait = b.wait_seconds ?? b.waitSeconds;
    const wait = rawWait === undefined ? MAX_WAIT_SECONDS : Number(rawWait);
    if (!Number.isFinite(wait) || wait < 0) return { ok: false, error: "wait_seconds must be a non-negative number" };
    return { ok: true, req: { kind: "mint", mode, mint, maxUsdc, waitSeconds: Math.min(Math.floor(wait), MAX_WAIT_SECONDS) } };
  }
  if (MINT.test(query)) return parseAgentRequest({ ...b, mint: query, query: undefined });
  if (!query) return { ok: false, error: "send a mint (preferred) or a query to look up candidate mints" };
  return { ok: true, req: { kind: "name", mode, query } };
}

/** The cap an unattended run may spend: the deployment's cap, lowered (never raised) by the caller's own. */
export function effectiveCap(deploymentCapUsdc: number, callerCapUsdc?: number): number {
  return callerCapUsdc === undefined ? deploymentCapUsdc : Math.min(deploymentCapUsdc, callerCapUsdc);
}

/** True when the quote may run without a person: synthetic runs cost nothing; live runs must quote at or under the cap. */
export function withinCap(mode: AgentMode, quoteUsdc: string, capUsdc: number): boolean {
  if (mode === "fixture") return true;
  const q = Number(quoteUsdc);
  return Number.isFinite(q) && q <= capUsdc + 1e-12;
}

export interface BriefJson {
  asset: { mint: string; name: string; symbol: string; confirmedBy: string; pools: string[] };
  synthetic: boolean;
  planner: { steps: Array<{ role: string; reason: string }>; decisions: string[]; quoteUsdc: string };
  summary: { status: "ok" | "withheld"; text: string; checkNext: string[]; reasons: string[] } | null;
  findings: Array<{ role: string; text: string; citations: string[]; confidence?: { level: string; reasons: string[] } }>;
  /** The Researcher's independent cross-check of CoinGecko figures (#99); absent when none ran. */
  crossCheck?: Array<{ role: string; metric: string; observationId: string; independentId?: string; driftId?: string; source: string; coingecko: number | string | null; independent: number | string | null; drift?: number; driftUnit?: string; status: string; note: string }>;
  withheld: Array<{ role: string; text: string | null; reasons: string[] }>;
  evidence: Array<{ id: string; metric: string; value: Observation["value"]; unit: string; coverage: string; source: string; retrievedAt: string; synthetic: boolean }>;
  charges: {
    network: string;
    currency: string;
    totalChargedUsdc: string;
    budget: string | null;
    explorer: string | null;
    calls: Array<{ role: string; status: number; inputTokens: number; outputTokens: number; costUsdc: string; receiptVerified: boolean }>;
  };
}

/** The machine-readable brief: what passed with its citations, what was withheld and why, and what was charged. */
export function briefJson(b: Brief): BriefJson {
  const findings: BriefJson["findings"] = [];
  const withheld: BriefJson["withheld"] = [];
  const cited = new Set<string>();
  for (const s of b.sections) {
    for (const f of s.findings) {
      if (f.status === "ok") {
        const citations = [...new Set([...f.claims.map((c) => c.observationId), ...citedIds(f.text)])];
        citations.forEach((c) => cited.add(c));
        findings.push({ role: s.role, text: f.text, citations, ...(f.confidence ? { confidence: f.confidence } : {}) });
      } else withheld.push({ role: s.role, text: f.text || null, reasons: f.reasons });
    }
  }
  if (b.summary?.status === "ok") citedIds(b.summary.text).forEach((c) => cited.add(c));
  const crossCheck: NonNullable<BriefJson["crossCheck"]> = b.sections.flatMap((s) => (s.crossCheck ?? []).map((k) => ({ role: s.role, ...k })))
    .map(({ role, metric, observationId, independentId, driftId, source, coingecko, independent, drift, driftUnit, status, note }) => ({
      role, metric, observationId, ...(independentId ? { independentId } : {}), ...(driftId ? { driftId } : {}), source, coingecko, independent,
      ...(drift !== undefined ? { drift } : {}), ...(driftUnit ? { driftUnit } : {}), status, note,
    }));
  // Every observation a cross-check names is evidence a reader may need, cited or not.
  for (const k of crossCheck) for (const id of [k.observationId, k.independentId, k.driftId]) if (id) cited.add(id);
  const evidence = b.packs
    .flatMap((p) => p.observations)
    .filter((o, i, all) => cited.has(o.id) && all.findIndex((x) => x.id === o.id) === i)
    .map((o) => ({
      id: o.id,
      metric: o.metric,
      value: o.value,
      unit: o.unit,
      coverage: o.coverage,
      source: o.derivation ? `derived: ${o.derivation.formula}` : o.source.endpoint,
      retrievedAt: o.source.retrievedAt,
      synthetic: o.source.synthetic,
    }));
  const p = b.payments;
  const cluster = p?.network === "solana-devnet" ? "?cluster=devnet" : "";
  const calls = (p?.calls ?? []).map((c) => ({ role: c.role, status: c.status, inputTokens: c.inputTokens, outputTokens: c.outputTokens, costUsdc: Number(c.cost).toFixed(6), receiptVerified: c.receiptVerified }));
  const total = calls.reduce((t, c) => t + Math.round(Number(c.costUsdc) * 1e6), 0);
  return {
    asset: { mint: b.asset.mint, name: b.asset.name, symbol: b.asset.symbol, confirmedBy: b.asset.confirmedBy, pools: b.asset.pools.map((x) => `${x.name} on ${x.dex}`) },
    synthetic: b.synthetic,
    planner: { steps: b.plan.steps.map((s) => ({ role: s.role, reason: s.reason })), decisions: b.plan.decisions, quoteUsdc: formatUsdc(b.plan.quoteMicro) },
    summary: b.summary ? { status: b.summary.status, text: b.summary.text, checkNext: b.summary.openQuestions, reasons: b.summary.reasons } : null,
    findings,
    withheld,
    evidence,
    ...(crossCheck.length ? { crossCheck } : {}),
    charges: {
      network: p?.network ?? "none",
      currency: p?.currency ?? "USDC",
      totalChargedUsdc: formatUsdc(total),
      budget: p?.budget ?? null,
      explorer: p ? `https://explorer.solana.com/address/${p.budget}${cluster}` : null,
      calls,
    },
  };
}

/* ---- The service behind /api/brief and /api/mcp, with its server pieces injected (tests use fixtures). ---- */

export interface AgentRun {
  id: string;
  createdAt: string;
  mode: AgentMode;
  mint: string | null;
  status: "running" | "done" | "failed";
  briefMarkdown: string | null;
  briefJson: unknown | null;
  chargedUsdc: string;
}

export interface AgentQuote {
  asset: { mint: string; symbol: string };
  steps: Array<{ role: string; reason: string }>;
  quoteUsdc: string;
  decisions: string[];
}

/** A refusal from the server (limits, unknown mint); carries the HTTP status. */
export interface Refusal {
  message: string;
  status: number;
  runningId?: string;
}

export interface AgentDeps {
  config(): { ready: boolean; autoMaxUsdc: number };
  candidates(mode: AgentMode, query: string): Promise<{ needsMint: true; reason: string } | { needsMint: false; candidates: unknown[] }>;
  quote(mode: AgentMode, mint: string): Promise<AgentQuote>;
  admit(mode: AgentMode, query: string, mint: string): Promise<{ id: string; execute: () => Promise<void> }>;
  get(id: string): Promise<AgentRun | undefined>;
  /** The run's failure message, if it failed. */
  failure(id: string): Promise<string | undefined>;
  /** Recognise a refusal thrown by quote() or admit(). */
  refusal(e: unknown): Refusal | undefined;
}

/** One answer of the agent API: an HTTP status and a JSON body. `pending` keeps a still-running brief alive after the response. */
export interface AgentReply {
  status: number;
  body: Record<string, unknown>;
  pending?: Promise<void>;
}



/** What a stored run looks like to an agent: status, and the brief once it is done. */
export async function runView(deps: AgentDeps, run: AgentRun, origin: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {
    id: run.id,
    status: run.status,
    mode: run.mode === "live" ? "live" : "synthetic",
    mint: run.mint,
    createdAt: run.createdAt,
    runUrl: `${origin}/runs/${run.id}`,
    poll: `${origin}/api/brief/${run.id}`,
  };
  if (run.status === "running") return out;
  if (run.status === "failed") {
    out.error = (await deps.failure(run.id)) ?? "the run failed";
    out.chargedUsdc = run.chargedUsdc;
    return out;
  }
  out.brief = run.briefJson ?? null;
  out.markdown = run.briefMarkdown;
  if (!run.briefJson) out.note = "This run finished before the JSON brief existed; only the Markdown is stored.";
  return out;
}

/** Look up candidate mints for a name. Hires nothing. */
export async function findToken(deps: AgentDeps, mode: AgentMode, query: string): Promise<AgentReply> {
  if (!query.trim()) return { status: 400, body: { error: "bad_request", message: "send a token name, symbol or mint" } };
  try {
    const r = await deps.candidates(mode, query.trim().slice(0, 80));
    if (r.needsMint) return { status: 422, body: { error: "mint_required", message: `${r.reason}. Send the exact mint.`, candidates: [] } };
    return { status: 200, body: { query, candidates: r.candidates.slice(0, 10) } };
  } catch (e) {
    return { status: 502, body: { error: "lookup_failed", message: e instanceof Error ? e.message : "lookup failed" } };
  }
}

/**
 * Run a brief for an agent with no person in the loop. A name gets candidates and no hire;
 * a mint is quoted, refused when over the unattended cap, admitted under the web app's limits,
 * and awaited for up to `wait_seconds`; a longer run answers 202 with a URL to poll.
 */
export async function agentBrief(deps: AgentDeps, input: unknown, origin: string): Promise<AgentReply> {
  const parsed = parseAgentRequest(input);
  if (!parsed.ok) return { status: 400, body: { error: "bad_request", message: parsed.error } };
  const req = parsed.req;
  if (req.kind === "name") {
    const found = await findToken(deps, req.mode, req.query);
    if (found.status !== 200) return found;
    return {
      status: 422,
      body: { error: "mint_required", message: "Names collide, so no agent was hired. Pick the exact mint from the candidates and send it as mint.", ...found.body },
    };
  }
  const cfg = deps.config();
  if (req.mode === "live" && !cfg.ready) return { status: 503, body: { error: "live_unavailable", message: "Live runs are not configured on this deployment. Send mode: synthetic." } };
  let q: AgentQuote;
  try {
    q = await deps.quote(req.mode, req.mint);
  } catch (e) {
    const status = deps.refusal(e)?.status ?? 502;
    return { status, body: { error: status === 404 ? "not_found" : "quote_failed", message: e instanceof Error ? e.message : "quote failed" } };
  }
  const cap = effectiveCap(cfg.autoMaxUsdc, req.maxUsdc);
  if (!withinCap(req.mode, q.quoteUsdc, cap)) {
    return {
      status: 409,
      body: { error: "quote_over_cap", message: `The plan quotes ${q.quoteUsdc} USDC, above the unattended cap of ${cap.toFixed(6)} USDC, so nothing was hired. A person can accept it on the web page.`, capUsdc: cap.toFixed(6), quote: q },
    };
  }
  let admitted: { id: string; execute: () => Promise<void> };
  try {
    admitted = await deps.admit(req.mode, `${q.asset.symbol} (agent)`, req.mint);
  } catch (e) {
    const r = deps.refusal(e);
    if (r) {
      const code = r.status === 429 ? "daily_cap_reached" : r.status === 409 ? "run_in_progress" : "refused";
      return { status: r.status, body: { error: code, message: `${r.message} Nothing was charged.`, ...(r.runningId ? { runningId: r.runningId } : {}) } };
    }
    return { status: 500, body: { error: "start_failed", message: "could not start the run" } };
  }
  const running = admitted.execute().catch(() => {}); // execute records its own failure on the run
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outcome = await Promise.race([
    running.then(() => "done" as const),
    new Promise<"timeout">((r) => (timer = setTimeout(() => r("timeout"), req.waitSeconds * 1000))),
  ]);
  clearTimeout(timer);
  const run = await deps.get(admitted.id);
  if (!run) return { status: 500, body: { error: "lost", message: "the run was not stored" } };
  const body = { ...(await runView(deps, run, origin)), planner: { steps: q.steps, decisions: q.decisions, quoteUsdc: q.quoteUsdc, capUsdc: cap.toFixed(6) } };
  if (outcome === "timeout") return { status: 202, body, pending: running };
  return { status: run.status === "done" ? 200 : 502, body };
}
