import "server-only";
import { randomUUID } from "node:crypto";
import { briefJson } from "../../src/agent.ts";
import { renderMarkdown, type Brief } from "../../src/brief.ts";
import { buildView } from "../../src/view.ts";
import { composeGlance, GLANCE_BUDGET_MS } from "./glance.ts";
import { RpcMintReader, type MintReader } from "../../src/equity/mint.ts";
import { EventLog, redact } from "../../src/events.ts";
import { confirm, resolve } from "../../src/mapping.ts";
import { runLocalBrief, runPaidBrief, watchCoinGecko } from "../../src/runner.ts";
import { findStock } from "../../src/equity/lookup.ts";
import { runStockComparison } from "../../src/equity/web.ts";
import { buyer, coingecko, coingeckoRwa, independentSources, liveConfig, mintReader, type Mode } from "./config.ts";
import { RUN_LIFETIME_MS, store } from "./store.ts";
import { isStockRun, refreshPlan } from "../../src/reportVersion.ts";
import type { OpenBudget } from "../../src/rap/budget.ts";
import { closeKept, openedByRun } from "./deeper.ts";

export class RunRefused extends Error {
  constructor(message: string, readonly status: number, readonly runningId?: string) {
    super(message);
  }
}

/** Check limits and record the run; the caller then executes it in the background with execute(). */
export async function admit(mode: Mode, query: string, mint: string, refreshOf?: string): Promise<{ id: string; execute: () => Promise<void> }> {
  const cfg = liveConfig();
  if (mode === "live") {
    if (!cfg.ready) throw new RunRefused(`Live runs are not configured on this deployment (missing ${cfg.missing.join(", ")}). Try a synthetic run.`, 503);
    await store().expireStale().catch(() => []);
    const running = await store().running();
    if (running) throw new RunRefused("A paid devnet run is in progress. Watch it, then start yours.", 409, running.id);
    const used = await store().liveRunsSince(new Date(Date.now() - 24 * 3600_000));
    if (used >= cfg.dailyCap) throw new RunRefused(`Today's ${cfg.dailyCap} paid devnet runs are used. Replay a stored run or try a synthetic one.`, 429);
  }
  const id = randomUUID();
  const settlement = mode === "live" ? cfg.network : "none";
  await store().create({ id, mode, settlement, query, mint });
  return { id, execute: () => execute(id, mode, query, mint, refreshOf) };
}

/**
 * Refresh an older brief to the latest report version (#117). The token and mode come from the
 * stored run, never from the request. A current brief for the token is reused instead of a new run
 * (for a paid run, one from the last 24 hours), so repeated presses start at most one paid run per
 * token per day; a new run is admitted under the same guards as any other.
 */
export async function admitRefresh(oldId: string): Promise<{ reused: string } | { id: string; execute: () => Promise<void> }> {
  const old = await store().get(oldId);
  if (!old || !old.mint) throw new RunRefused("no such run", 404);
  if (isStockRun(old.mint)) throw new RunRefused("A tokenized stock comparison has no brief version to refresh. Start a new comparison instead.", 400);
  if (old.status === "running") throw new RunRefused("This run is still in progress.", 409, old.id);
  const latest = await store().latestBrief(old.mint, old.mode);
  const plan = refreshPlan(
    { id: old.id, createdAt: old.createdAt, mode: old.mode, status: old.status, version: old.reportVersion },
    latest && { id: latest.id, createdAt: latest.createdAt, mode: latest.mode, status: latest.status, version: latest.reportVersion },
  );
  if ("reuse" in plan) return { reused: plan.reuse };
  const query = old.query.replace(/\s*\((agent|refresh)\)$/, "").slice(0, 70);
  return admit(old.mode, `${query} (refresh)`, old.mint, old.id);
}

async function execute(id: string, mode: Mode, query: string, mint: string, refreshOf?: string): Promise<void> {
  const started = Date.now();
  const log = new EventLog();
  // Keep writes in event order without blocking the run on the database.
  let chain = Promise.resolve();
  log.on((e) => {
    chain = chain.then(() => store().append(id, e)).catch(() => {});
  });
  const cfg = liveConfig();
  log.emit({ type: "run.started", mode, settlement: mode === "live" ? cfg.network : "none", data: mode === "live" ? "coingecko-live" : "coingecko-fixture", query });
  let markdown: string | null = null;
  let json: unknown;
  let done: Brief | null = null;
  let status: "done" | "failed" = "failed";
  let kept: OpenBudget | undefined;
  try {
    const client = coingecko(mode);
    watchCoinGecko(client, log.emit);
    const r = await resolve(client, mint);
    if (r.kind !== "candidates" || !r.candidates[0]) throw new Error("the confirmed mint no longer resolves");
    const asset = await confirm(client, r.candidates[0], "selection");
    log.emit({ type: "asset.confirmed", mint: asset.mint, name: asset.name, symbol: asset.symbol });
    const brief =
      mode === "live"
        ? await runPaidBrief({ client, asset, origin: cfg.providersOrigin, network: cfg.network, rpcUrl: cfg.rpcUrl, payer: buyer(), maxTotal: cfg.maxBudgetMicro, emit: log.emit, mintReader: mainnetMints(), sources: independentSources(mode), keepOpen: (s) => { kept = s; } })
        : await runLocalBrief(client, asset, log.emit, undefined, independentSources(mode));
    markdown = renderMarkdown(brief);
    json = briefJson(brief);
    done = brief;
    status = "done";
  } catch (error) {
    if (!log.events.some((e) => e.type === "run.finished")) {
      log.emit({ type: "run.finished", ok: false, error: redact(error instanceof Error ? error.message : String(error)), totalChargedUsdc: "0.000000" });
    }
  }
  await chain;
  const finished = log.events.findLast((e) => e.type === "run.finished");
  const charged = finished && finished.type === "run.finished" ? finished.totalChargedUsdc : "0";
  await store().finish(id, status, markdown, charged, json, done, null, refreshOf ? { refreshOf } : {});
  // The Budget stays open for paid Go deeper (#144). If its state can't be stored nobody could
  // close it later, so close it now instead.
  if (kept) {
    const state = openedByRun(kept);
    const stored = await store().setDeeper(id, state).then(() => true, () => false);
    if (!stored) await closeKept(state).catch(() => {});
  }
  // The A2UI step (#89) runs after the brief is out: the reader gets the rule layout at once and the
  // model's layout replaces it when it passes the checks. A free model can need over a minute, so it
  // gets what is left of the function's lifetime, up to GLANCE_BUDGET_MS.
  if (done) {
    const left = RUN_LIFETIME_MS - (Date.now() - started) - 20_000;
    if (left >= 20_000) {
      const glance = await composeGlance(buildView(done), Math.min(GLANCE_BUDGET_MS, left)).catch(() => null);
      if (glance) await store().setGlance(id, glance).catch(() => {});
    }
  }
}

/**
 * Mint reads for live runs: the asset is a mainnet token even when settlement is on devnet.
 * One getAccountInfo per run; REDD_MAINNET_RPC_URL overrides the public endpoint.
 */
function mainnetMints(): MintReader {
  // A slow RPC must not hold a paid run open: after 8 s the read fails and the authority shows as unknown.
  return new RpcMintReader(process.env.REDD_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com", (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(8000) }));
}

/**
 * Admit a tokenized stock comparison (issue #57). It hires no specialist and pays
 * nothing, so it never counts against the paid-run cap; it has its own daily cap.
 */
export async function admitStock(mode: Mode, query: string, rwaId: string): Promise<{ id: string; execute: () => Promise<void> }> {
  const cfg = liveConfig();
  if (mode === "live") {
    if (!cfg.stockReady) throw new RunRefused("Live stock comparisons are not configured on this deployment. Try a synthetic run.", 503);
    const used = await store().liveRunsSince(new Date(Date.now() - 24 * 3600_000), "free");
    if (used >= cfg.stockDailyCap) throw new RunRefused(`Today's ${cfg.stockDailyCap} live stock comparisons are used. Replay a stored run.`, 429);
  }
  const id = randomUUID();
  await store().create({ id, mode, settlement: "none", query, mint: `rwa:${rwaId}` });
  return { id, execute: () => executeStock(id, mode, query, rwaId) };
}

async function executeStock(id: string, mode: Mode, query: string, rwaId: string): Promise<void> {
  const log = new EventLog();
  let chain = Promise.resolve();
  log.on((e) => {
    chain = chain.then(() => store().append(id, e)).catch(() => {});
  });
  log.emit({ type: "run.started", mode, settlement: "none", data: mode === "live" ? "coingecko-live" : "coingecko-fixture", query, kind: "stock" });
  let markdown: string | null = null;
  let status: "done" | "failed" = "failed";
  try {
    const client = coingeckoRwa(mode);
    watchCoinGecko(client, log.emit);
    const run = await runStockComparison(client, mintReader(mode), rwaId, log.emit);
    markdown = run.markdown;
    const ok = run.result.wrappers.length > 0;
    log.emit({ type: "run.finished", ok, ...(ok ? {} : { error: run.result.warnings[0] ?? "no Solana wrapper to compare" }), totalChargedUsdc: "0.000000" });
    status = ok ? "done" : "failed";
  } catch (error) {
    log.emit({ type: "run.finished", ok: false, error: redact(error instanceof Error ? error.message : String(error)), totalChargedUsdc: "0.000000" });
  }
  await chain;
  await store().finish(id, status, markdown, "0");
}

/** A tokenized stock matching the query on CoinGecko's RWA list, if any. A lookup failure is not a match. */
async function stockFor(mode: Mode, query: string) {
  try {
    return await findStock(coingeckoRwa(mode), query);
  } catch {
    return null;
  }
}

/** Candidates for a name or mint, for the judge to confirm, plus a tokenized stock offer when one matches. */
export async function candidates(mode: Mode, query: string) {
  const [r, stock] = await Promise.all([resolve(coingecko(mode), query), stockFor(mode, query)]);
  if (r.kind !== "candidates") return { needsMint: true as const, reason: r.reason, stock };
  return {
    needsMint: false as const,
    stock,
    candidates: r.candidates.map((c) => ({
      mint: c.mint,
      name: c.name,
      symbol: c.symbol,
      pools: c.pools.length,
      top: c.pools[0] ? `${c.pools[0].name} on ${c.pools[0].dex}` : null,
      listed: Boolean(c.coinId),
    })),
  };
}

/** The plan and price for a confirmed mint, before anything is hired. */
export async function quote(mode: Mode, mint: string) {
  const { safetyPack } = await import("../../src/packs.ts");
  const { plan } = await import("../../src/planner.ts");
  const { DEVNET_FLOOR, formatUsdc } = await import("../../src/tariff.ts");
  const client = coingecko(mode);
  const r = await resolve(client, mint);
  if (r.kind !== "candidates" || !r.candidates[0]) throw new RunRefused(r.kind === "needs_mint" ? r.reason : "no candidate", 404);
  const asset = await confirm(client, r.candidates[0], "selection");
  const p = plan(asset, await safetyPack(client, asset), DEVNET_FLOOR, Number(liveConfig().maxBudgetMicro));
  return {
    asset: { mint: asset.mint, name: asset.name, symbol: asset.symbol, pools: asset.pools.map((x) => `${x.name} on ${x.dex}`) },
    steps: p.steps.map((s) => ({ role: s.role, reason: s.reason })),
    quoteUsdc: formatUsdc(p.quoteMicro),
    decisions: p.decisions,
    lockUsdc: mode === "live" ? "about 0.08 (returned, less charges, when the Budget closes)" : "none (synthetic run)",
  };
}
