import "server-only";
import { randomUUID } from "node:crypto";
import { briefJson } from "../../src/agent.ts";
import { renderMarkdown, type Brief } from "../../src/brief.ts";
import { RpcMintReader, type MintReader } from "../../src/equity/mint.ts";
import { EventLog, redact } from "../../src/events.ts";
import { confirm, resolve } from "../../src/mapping.ts";
import { runLocalBrief, runPaidBrief, watchCoinGecko } from "../../src/runner.ts";
import { buyer, coingecko, liveConfig, type Mode } from "./config.ts";
import { store } from "./store.ts";

export class RunRefused extends Error {
  constructor(message: string, readonly status: number, readonly runningId?: string) {
    super(message);
  }
}

/** Check limits and record the run; the caller then executes it in the background with execute(). */
export async function admit(mode: Mode, query: string, mint: string): Promise<{ id: string; execute: () => Promise<void> }> {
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
  return { id, execute: () => execute(id, mode, query, mint) };
}

async function execute(id: string, mode: Mode, query: string, mint: string): Promise<void> {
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
  try {
    const client = coingecko(mode);
    watchCoinGecko(client, log.emit);
    const r = await resolve(client, mint);
    if (r.kind !== "candidates" || !r.candidates[0]) throw new Error("the confirmed mint no longer resolves");
    const asset = await confirm(client, r.candidates[0], "selection");
    log.emit({ type: "asset.confirmed", mint: asset.mint, name: asset.name, symbol: asset.symbol });
    const brief =
      mode === "live"
        ? await runPaidBrief({ client, asset, origin: cfg.providersOrigin, network: cfg.network, rpcUrl: cfg.rpcUrl, payer: buyer(), maxTotal: cfg.maxBudgetMicro, emit: log.emit, mintReader: mainnetMints() })
        : await runLocalBrief(client, asset, log.emit);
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
  await store().finish(id, status, markdown, charged, json, done);
}

/**
 * Mint reads for live runs: the asset is a mainnet token even when settlement is on devnet.
 * One getAccountInfo per run; REDD_MAINNET_RPC_URL overrides the public endpoint.
 */
function mainnetMints(): MintReader {
  // A slow RPC must not hold a paid run open: after 8 s the read fails and the authority shows as unknown.
  return new RpcMintReader(process.env.REDD_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com", (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(8000) }));
}

/** Candidates for a name or mint, for the judge to confirm. */
export async function candidates(mode: Mode, query: string) {
  const r = await resolve(coingecko(mode), query);
  if (r.kind !== "candidates") return { needsMint: true as const, reason: r.reason };
  return {
    needsMint: false as const,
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
