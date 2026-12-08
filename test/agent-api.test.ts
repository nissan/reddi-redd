/** Unattended and agent-callable briefs (issue #60, REDD-029): SC-029-01..05 against synthetic fixtures. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { agentBrief, briefJson, effectiveCap, parseAgentRequest, withinCap, type AgentDeps, type AgentMode, type AgentRun } from "../src/agent.ts";
import { handleMcp, TOOLS } from "../src/mcp.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport } from "../src/evidence/transport.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { safetyPack } from "../src/packs.ts";
import { plan } from "../src/planner.ts";
import { runLocalBrief } from "../src/runner.ts";
import { renderMarkdown } from "../src/brief.ts";
import { DEVNET_FLOOR, formatUsdc } from "../src/tariff.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;
const LISTED = MINTS.acme_protocol_listed!;
const client = () => new CoinGeckoClient(new FixtureTransport(DIR));

class Refused extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * The hosted deps, rebuilt on fixtures. "live" here still reads synthetic data and pays nothing;
 * it only exercises the cap and the daily limit, which apply to live runs.
 */
function fakeDeps(opts: { autoMaxUsdc?: number; dailyCap?: number; delayMs?: number } = {}) {
  const runs = new Map<string, AgentRun>();
  const calls = { admitted: 0, hired: 0 };
  let live = 0;
  const deps: AgentDeps = {
    config: () => ({ ready: true, autoMaxUsdc: opts.autoMaxUsdc ?? 0.01 }),
    async candidates(_mode, query) {
      const r = await resolve(client(), query);
      if (r.kind !== "candidates") return { needsMint: true, reason: r.reason };
      return { needsMint: false, candidates: r.candidates.map((c) => ({ mint: c.mint, name: c.name, symbol: c.symbol })) };
    },
    async quote(_mode, mint) {
      const c = client();
      const r = await resolve(c, mint);
      if (r.kind !== "candidates" || !r.candidates[0]) throw new Refused("no candidate", 404);
      const asset = await confirm(c, r.candidates[0], "selection");
      const p = plan(asset, await safetyPack(c, asset), DEVNET_FLOOR, 100_000);
      return { asset: { mint: asset.mint, symbol: asset.symbol }, steps: p.steps, quoteUsdc: formatUsdc(p.quoteMicro), decisions: p.decisions };
    },
    async admit(mode: AgentMode, _query, mint) {
      if (mode === "live") {
        if (live >= (opts.dailyCap ?? 20)) throw new Refused("Today's paid devnet runs are used.", 429);
        live++;
      }
      calls.admitted++;
      const id = `00000000-0000-4000-8000-${String(runs.size).padStart(12, "0")}`;
      const run: AgentRun = { id, createdAt: new Date().toISOString(), mode, mint, status: "running", briefMarkdown: null, briefJson: null, chargedUsdc: "0" };
      runs.set(id, run);
      return {
        id,
        execute: async () => {
          calls.hired++;
          if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
          const c = client();
          const r = await resolve(c, mint);
          if (r.kind !== "candidates") throw new Error();
          const brief = await runLocalBrief(c, await confirm(c, r.candidates[0]!, "selection"), () => {});
          Object.assign(run, { status: "done", briefMarkdown: renderMarkdown(brief), briefJson: briefJson(brief) });
        },
      };
    },
    get: async (id) => runs.get(id),
    failure: async () => undefined,
    refusal: (e) => (e instanceof Refused ? { message: e.message, status: e.status } : undefined),
  };
  return { deps, calls };
}

const ORIGIN = "https://redd.example";

test("SC-029-03: a POST with a valid mint returns findings with citations, withheld items with reasons, and charges", async () => {
  const { deps } = fakeDeps();
  const r = await agentBrief(deps, { mint: LISTED, mode: "synthetic" }, ORIGIN);
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "done");
  assert.equal(r.body.runUrl, `${ORIGIN}/runs/${r.body.id}`);
  const brief = r.body.brief as ReturnType<typeof briefJson>;
  assert.equal(brief.asset.mint, LISTED);
  assert.equal(brief.synthetic, true);
  assert.ok(brief.findings.length > 0, "some findings pass");
  for (const f of brief.findings) assert.ok(f.citations.length > 0, `finding cites evidence: ${f.text}`);
  const ids = new Set(brief.evidence.map((e) => e.id));
  for (const f of brief.findings) for (const c of f.citations) assert.ok(ids.has(c), `citation ${c} resolves to evidence`);
  assert.ok(Array.isArray(brief.withheld));
  for (const w of brief.withheld) assert.ok(w.reasons.length > 0, "every withheld item says why");
  assert.equal(brief.charges.network, "none");
  assert.equal(brief.charges.totalChargedUsdc, "0.000000");
  // Use case 4: the planner's choices travel with the answer.
  const planner = r.body.planner as { decisions: string[]; steps: unknown[] };
  assert.ok(planner.decisions.length > 0);
  assert.deepEqual(brief.planner.decisions, planner.decisions);
});

test("SC-029-04: a name without a mint hires nobody and lists candidate mints", async () => {
  const { deps, calls } = fakeDeps();
  const r = await agentBrief(deps, { query: "ACME", mode: "synthetic" }, ORIGIN);
  assert.equal(r.status, 422);
  assert.equal(r.body.error, "mint_required");
  const cands = r.body.candidates as Array<{ mint: string }>;
  assert.ok(cands.length >= 2, "both ACME mints are offered");
  assert.equal(calls.admitted, 0);
  const none = await agentBrief(deps, { query: "nothingburger", mode: "synthetic" }, ORIGIN);
  assert.equal(none.status, 422);
  assert.equal(calls.admitted, 0);
});

test("SC-029-02: a quote over the cap does not start and returns the quote", async () => {
  const { deps, calls } = fakeDeps({ autoMaxUsdc: 0.000001 });
  const r = await agentBrief(deps, { mint: LISTED, mode: "live" }, ORIGIN);
  assert.equal(r.status, 409);
  assert.equal(r.body.error, "quote_over_cap");
  assert.ok((r.body.quote as { quoteUsdc: string }).quoteUsdc);
  assert.equal(calls.admitted, 0);
  // A caller's own cap can lower the deployment's cap but never raise it.
  const { deps: d2, calls: c2 } = fakeDeps({ autoMaxUsdc: 0.01 });
  assert.equal((await agentBrief(d2, { mint: LISTED, mode: "live", max_usdc: 0.000001 }, ORIGIN)).status, 409);
  assert.equal(c2.admitted, 0);
  assert.equal(effectiveCap(0.01, 5), 0.01);
  assert.equal(effectiveCap(0.01, 0.001), 0.001);
});

test("SC-029-01: under the cap a live-mode call starts with no further step and ends in a brief", async () => {
  const { deps, calls } = fakeDeps({ autoMaxUsdc: 0.01 });
  const r = await agentBrief(deps, { mint: LISTED, mode: "live" }, ORIGIN);
  assert.equal(r.status, 200);
  assert.equal(calls.hired, 1);
  assert.ok(withinCap("live", "0.001800", 0.01));
  assert.ok(!withinCap("live", "0.020000", 0.01));
  assert.ok(withinCap("fixture", "9", 0), "synthetic runs cost nothing");
});

test("SC-029-05: when the daily cap is reached the call is refused clearly and nothing is hired", async () => {
  const { deps, calls } = fakeDeps({ dailyCap: 1 });
  assert.equal((await agentBrief(deps, { mint: LISTED, mode: "live" }, ORIGIN)).status, 200);
  const r = await agentBrief(deps, { mint: LISTED, mode: "live" }, ORIGIN);
  assert.equal(r.status, 429);
  assert.equal(r.body.error, "daily_cap_reached");
  assert.match(String(r.body.message), /Nothing was charged/);
  assert.equal(calls.hired, 1);
});

test("a slow run answers 202 with a URL to poll and keeps running", async () => {
  const { deps } = fakeDeps({ delayMs: 50 });
  const r = await agentBrief(deps, { mint: LISTED, mode: "synthetic", wait_seconds: 0 }, ORIGIN);
  assert.equal(r.body.status, "running");
  assert.equal(r.status, 202);
  assert.equal(r.body.poll, `${ORIGIN}/api/brief/${r.body.id}`);
  await r.pending;
  assert.equal((await deps.get(String(r.body.id)))?.status, "done");
});

test("requests are validated before anything is looked up", () => {
  assert.equal(parseAgentRequest({}).ok, false);
  assert.equal(parseAgentRequest({ mint: "not-a-mint" }).ok, false);
  assert.equal(parseAgentRequest({ mint: LISTED, mode: "mainnet" }).ok, false);
  assert.equal(parseAgentRequest({ mint: LISTED, max_usdc: -1 }).ok, false);
  const p = parseAgentRequest({ query: LISTED, wait_seconds: 9999 });
  assert.ok(p.ok && p.req.kind === "mint" && p.req.waitSeconds === 240 && p.req.mode === "live", "a mint sent as query is a mint; wait is bounded");
});

test("MCP: initialize, list tools and call the brief tool", async () => {
  const { deps } = fakeDeps();
  const tools = {
    findToken: async ({ query }: { query: string }) => {
      const r = await agentBrief(deps, { query, mode: "synthetic" }, ORIGIN);
      return { body: r.body, isError: false };
    },
    brief: async ({ mint }: { mint: string }) => {
      const r = await agentBrief(deps, { mint, mode: "synthetic" }, ORIGIN);
      return { body: r.body, isError: r.status >= 400 };
    },
  };
  const server = { name: "reddi-redd", version: "test" };
  const init = (await handleMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, tools, server)) as { result: { protocolVersion: string; capabilities: { tools: unknown } } };
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.ok(init.result.capabilities.tools);
  assert.equal(await handleMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, tools, server), null);
  const list = (await handleMcp({ jsonrpc: "2.0", id: 2, method: "tools/list" }, tools, server)) as { result: { tools: Array<{ name: string }> } };
  assert.deepEqual(list.result.tools.map((t) => t.name), TOOLS.map((t) => t.name));
  const call = (await handleMcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "due_diligence_brief", arguments: { mint: LISTED } } }, tools, server)) as {
    result: { isError: boolean; structuredContent: { brief: { findings: unknown[] } }; content: Array<{ type: string; text: string }> };
  };
  assert.equal(call.result.isError, false);
  assert.ok(call.result.structuredContent.brief.findings.length > 0);
  assert.equal(JSON.parse(call.result.content[0]!.text).status, "done");
  const bad = (await handleMcp({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "nope" } }, tools, server)) as { error: { code: number } };
  assert.equal(bad.error.code, -32602);
  const unknown = (await handleMcp({ jsonrpc: "2.0", id: 5, method: "resources/list" }, tools, server)) as { error: { code: number } };
  assert.equal(unknown.error.code, -32601);
});
