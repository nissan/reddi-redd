/** Flow view and replay pacing (issue #33): pure functions the web view folds events through. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule, totalMs } from "../lib/client/replay.ts";
import { fold, hop, endpointLabel, networkLabel } from "../lib/client/flow.ts";
import type { Stamped } from "../src/events.ts";

let seq = 0;
const at = (ms: number) => new Date(Date.UTC(2026, 11, 6) + ms).toISOString();
const ev = (ms: number, e: Record<string, unknown>): Stamped => ({ ...(e as object), seq: ++seq, at: at(ms) }) as Stamped;

test("replay slows real gaps by the chosen speed with a readable minimum", () => {
  const b = schedule([0, 100, 600], { speed: 0.2 });
  assert.deepEqual(b.map((x) => x.delayMs), [0, 800, 2500]);
  assert.equal(totalMs(b), 3300);
  assert.deepEqual(schedule([0, 100], { speed: 1 }).map((x) => x.delayMs), [0, 250]);
});

test("replay compresses long model waits and keeps the real duration", () => {
  const b = schedule([0, 42_000], { speed: 0.1 });
  assert.equal(b[1]!.delayMs, 2500);
  assert.equal(b[1]!.compressedFromMs, 42_000);
});

test("fold tracks a paid run: charges, receipts, budget and finish", () => {
  const events = [
    ev(0, { type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "JUP" }),
    ev(10, { type: "coingecko.call", role: "planner", endpoint: "/onchain/search/pools?query=JUP", status: 200, ms: 120 }),
    ev(20, { type: "budget.opened", budget: "HRSfZyHiHK2hRoC65ueCZVY28vwTDqTFa14Dbs12SyWT", signature: "sig", totalUsdc: "0.080000", currency: "USDC" }),
    ev(30, { type: "specialist.request", role: "market", provider: "p" }),
    ev(9000, { type: "specialist.response", role: "market", provider: "p", status: 200, ms: 8970, inputTokens: 900, outputTokens: 3000, costUsdc: "0.000345", receiptVerified: true }),
    ev(9010, { type: "findings.checked", role: "market", passed: 3, withheld: 0, reasons: [] }),
    ev(9100, { type: "specialist.request", role: "safety", provider: "p" }),
    ev(9200, { type: "specialist.response", role: "safety", provider: "p", status: 502, ms: 100, inputTokens: 0, outputTokens: 0, costUsdc: "0", receiptVerified: false, error: "upstream" }),
    ev(9300, { type: "budget.closed", signature: "sig2" }),
    ev(9400, { type: "run.finished", ok: true, totalChargedUsdc: "0.000345" }),
  ];
  const s = fold(events);
  assert.equal(s.coingeckoCalls, 1);
  assert.equal(s.chargedUsdc.toFixed(6), "0.000345");
  assert.equal(s.nodes.market.status, "done");
  assert.ok(s.nodes.market.lines.includes("receipt verified"));
  assert.equal(s.nodes.safety.status, "failed");
  assert.equal(s.nodes.solana.status, "done");
  assert.equal(s.finished?.ok, true);
  // A prefix shows the run mid-flight.
  assert.equal(fold(events, 4).nodes.market.status, "busy");
  assert.match(networkLabel(s), /Solana devnet/);
  assert.equal(hop(events[7]!)?.tone, "fail");
  assert.match(hop(events[4]!)!.label, /receipt verified/);
});

test("synthetic runs are labelled as nothing paid", () => {
  const s = fold([ev(0, { type: "run.started", mode: "fixture", settlement: "none", data: "coingecko-fixture", query: "ACME" })]);
  assert.match(networkLabel(s), /nothing paid/);
  assert.equal(endpointLabel("/onchain/networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN/pools"), "token/pools");
});

test("stock comparison runs draw mint reads to Solana and say nothing is paid (issue #57)", () => {
  const events = [
    ev(0, { type: "run.started", mode: "live", settlement: "none", data: "coingecko-live", query: "Tesla", kind: "stock" }),
    ev(10, { type: "coingecko.call", role: "planner", endpoint: "/rwas/tesla", status: 200, ms: 90 }),
    ev(20, { type: "mint.read", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", found: true, ms: 80 }),
    ev(30, { type: "wrappers.compared", rwaId: "tesla", name: "Tesla", symbol: "TSLA", wrappers: [], closest: "TSLAx", passed: 2, withheld: 0, reasons: [] }),
    ev(40, { type: "run.finished", ok: true, totalChargedUsdc: "0.000000" }),
  ];
  const s = fold(events);
  assert.equal(s.kind, "stock");
  assert.equal(s.nodes.solana.status, "done");
  assert.match(s.nodes.solana.lines[0]!, /1 mint account read/);
  assert.equal(s.nodes.market.status, "idle", "no specialist hired");
  assert.match(s.nodes.hub.lines.join(" "), /nothing paid/);
  assert.match(networkLabel(s), /Solana mainnet.*nothing paid/);
  assert.deepEqual(hop(events[2]!), { from: "hub", to: "solana", label: "mint account XsDo…HzoB read (mainnet)", tone: "info" });
});

test("an endpoint with several mints reads as one placeholder", () => {
  assert.equal(endpointLabel("/onchain/simple/networks/solana/token_price/XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB,KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo"), "/onchain/simple/networks/solana/token_price/<mints>");
});

test("SC-028-03: a checker catch is amber, a specialist with no usable answer is red", () => {
  const base = [
    ev(0, { type: "run.started", mode: "live", settlement: "solana-devnet", data: "coingecko-live", query: "JUP" }),
    ev(10, { type: "specialist.request", role: "safety", provider: "p" }),
    ev(20, { type: "specialist.response", role: "safety", provider: "p", status: 200, ms: 10, inputTokens: 1, outputTokens: 1, costUsdc: "0.000001", receiptVerified: true }),
  ];
  const caught = fold([...base, ev(30, { type: "findings.checked", role: "safety", passed: 2, withheld: 1, reasons: ["S4 value differs"] })]);
  assert.equal(caught.nodes.safety.status, "caught");
  assert.ok(caught.nodes.safety.lines.includes("2 passed · checker caught 1"));
  const failed = fold([...base, ev(30, { type: "findings.checked", role: "safety", passed: 0, withheld: 1, reasons: ["x"], failed: true })]);
  assert.equal(failed.nodes.safety.status, "failed");
  // Runs stored before the event carried `failed` are still read correctly.
  const old = fold([...base, ev(30, { type: "findings.checked", role: "safety", passed: 0, withheld: 1, reasons: ["safety specialist output was not valid findings JSON"] })]);
  assert.equal(old.nodes.safety.status, "failed");
  const oldCatch = fold([...base, ev(30, { type: "findings.checked", role: "safety", passed: 0, withheld: 1, reasons: ["S4 value differs"] })]);
  assert.equal(oldCatch.nodes.safety.status, "caught");
  // The composer: a withheld summary is a catch, an unavailable one a failure.
  assert.equal(fold([...base, ev(40, { type: "summary.checked", status: "withheld", reasons: ["cites a withheld finding"] })]).nodes.composer.status, "caught");
  assert.equal(fold([...base, ev(40, { type: "summary.checked", status: "withheld", reasons: ["composer unavailable"], failed: true })]).nodes.composer.status, "failed");
});

test("SC-028-02: the gallery shows complete briefs, pinned first, one per token", async () => {
  const { pickExamples, pinnedIds, complete } = await import("../lib/examples.ts");
  const md = (name: string, extra = "") => `# Due-diligence brief: ${name}\n\n- Mint: \`m\` (Solana)\n\n## Summary\n\nHealthy pools [L1] and no authorities [S1].\n\n## Market\n- Price $1 [M2].\n\n## Liquidity\n- Pool $5 [L1].\n\n## Safety\n${extra || "- No mint authority [S1]."}\n`;
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const row = (n: number, o: Record<string, unknown>) => ({ id: id(n), createdAt: new Date(Date.UTC(2026, 11, n)).toISOString(), mode: "live" as const, status: "done" as const, query: `T${n}`, mint: `mint${n}`, briefMarkdown: md(`T${n}`), chargedUsdc: "0.0015", ...o });
  const runs = [
    row(1, {}),
    row(2, { briefMarkdown: md("Broken", "- _Withheld: safety specialist output was not valid findings JSON._") }),
    row(3, { briefMarkdown: md("Caught", "- _Withheld by the claim checker: S4 differs._\n- No mint authority [S1].") }),
    row(4, { status: "failed" }),
    row(5, { mint: "mint1" }),
    row(6, { mode: "fixture", briefMarkdown: md("Acme") }),
    row(7, { status: "running", briefMarkdown: null }),
  ];
  assert.equal(complete(runs[1]!.briefMarkdown!), false);
  assert.equal(complete(runs[2]!.briefMarkdown!), true);
  const ex = pickExamples(runs, [id(1)]);
  assert.deepEqual(ex.map((e) => e.id), [id(1), id(3), id(6)]);
  assert.equal(ex[0]!.pinned, true);
  assert.equal(ex[0]!.teaser, "Healthy pools and no authorities.");
  // A summary the checker caught is still a complete brief, ranked after clean ones; a failed composer is not.
  const caught = md("Jito", "- No mint authority [S1].").replace("Healthy pools [L1] and no authorities [S1].", "- _Summary withheld: number 10 is not allowed in the summary; cite the finding's [ID] instead._");
  const failedComposer = caught.replace("number 10 is not allowed in the summary; cite the finding's [ID] instead", "composer unavailable (HTTP 502; failed calls are not charged), on the first try and on one retry");
  assert.equal(complete(caught), true);
  assert.equal(complete(failedComposer), false);
  const ranked = pickExamples([row(8, { createdAt: new Date(Date.UTC(2026, 11, 20)).toISOString(), briefMarkdown: caught }), row(9, { briefMarkdown: failedComposer }), row(1, {})], []);
  assert.deepEqual(ranked.map((e) => e.id), [id(1), id(8)]);
  assert.deepEqual(pinnedIds(` ${id(1)} , nope,${id(3)}`), [id(1), id(3)]);
});

test("SC-052-04: 2x and 3x replays are really faster, think pauses included", () => {
  const times = [0, 400, 900, 9000, 9300, 20000];
  const at = (speed: number) => totalMs(schedule(times, { speed }));
  assert.ok(at(2) < at(1) * 0.6);
  assert.ok(at(3) < at(2) * 0.75);
  const fast = schedule(times, { speed: 3 });
  assert.equal(fast[3]!.compressedFromMs, 8100);
});
