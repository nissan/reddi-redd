/**
 * Pure mapping from run events to what the flow view draws: which hop animates for
 * an event, and the state of every node after a prefix of the stream. The view and
 * the replay both fold the same events, so a replay shows exactly what live showed.
 */
import type { Stamped } from "../../src/events.ts";

export type NodeId = "hub" | "market" | "liquidity" | "safety" | "composer" | "coingecko" | "solana" | "browser";
export type Tone = "info" | "ok" | "pay" | "fail";

export interface Hop {
  from: NodeId;
  to: NodeId;
  label: string;
  tone: Tone;
}

export interface NodeState {
  /** caught: the answer arrived and the checker withheld part of it (amber), unlike failed (red). */
  status: "idle" | "busy" | "done" | "caught" | "failed";
  lines: string[];
}

const AGENTS = ["market", "liquidity", "safety", "composer"] as const;

const short = (s: string, n = 6) => (s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);

/** The endpoint as a judge would read it, without mints or query strings. */
export function endpointLabel(path: string): string {
  return path.replace(/\/[1-9A-HJ-NP-Za-km-z]{32,44}(?:,[1-9A-HJ-NP-Za-km-z]{32,44})*/g, (m) => (m.includes(",") ? "/<mints>" : "/<mint>")).replace(/^\/onchain\/networks\/solana\/tokens\/<mint>/, "token");
}

export function hop(e: Stamped): Hop | null {
  switch (e.type) {
    case "coingecko.call":
      return { from: "hub", to: "coingecko", label: `${endpointLabel(e.endpoint)} → ${e.status}${e.role !== "planner" ? ` for ${e.role}` : ""}`, tone: e.status < 400 ? "info" : "fail" };
    case "mint.read":
      return { from: "hub", to: "solana", label: `mint account ${short(e.mint, 4)} ${e.found ? "read" : "not found"} (mainnet)`, tone: e.found ? "info" : "fail" };
    case "budget.opened":
      return { from: "hub", to: "solana", label: `Budget opened, ${e.totalUsdc} ${e.currency} locked`, tone: "pay" };
    case "budget.closed":
      return { from: "solana", to: "hub", label: "Budget closed, unspent USDC returns", tone: "pay" };
    case "budget.kept":
      return { from: "solana", to: "hub", label: "Budget kept open for Go deeper until you Finalise", tone: "pay" };
    case "specialist.request":
      return { from: "hub", to: e.role, label: `hire ${e.role}`, tone: "info" };
    case "specialist.response": {
      if (e.status !== 200) return { from: e.role, to: "hub", label: `${e.role} failed${e.error ? `: ${e.error}` : ` (HTTP ${e.status})`}, not charged`, tone: "fail" };
      const paid = e.provider !== "local-fixture";
      return {
        from: e.role,
        to: "hub",
        label: paid ? `${e.outputTokens} tokens · ${e.costUsdc} USDC · receipt ${e.receiptVerified ? "verified" : "NOT verified"}` : `${e.role} answered (synthetic, no charge)`,
        tone: paid && !e.receiptVerified ? "fail" : paid ? "pay" : "ok",
      };
    }
    case "brief.delivered":
      return { from: "hub", to: "browser", label: e.format === "view" ? "composed brief UI → your browser" : "composed brief → your browser", tone: "ok" };
    default:
      return null;
  }
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What the Researcher handed to the browser, counted from the view served (#87); empty for a Markdown-only brief. */
export function deliveredContents(e: Extract<Stamped, { type: "brief.delivered" }>): string {
  if (e.format === "markdown") return "";
  return [e.answers ? plural(e.answers, "answer") : "", e.sentences ? plural(e.sentences, "checked sentence") : "", e.figures ? plural(e.figures, "cited figure") : ""].filter(Boolean).join(" · ");
}

/** The event list's line for the hand-off. */
export function deliveredSentence(e: Extract<Stamped, { type: "brief.delivered" }>): string {
  const c = deliveredContents(e);
  return `Researcher composed the brief${e.format === "view" ? ` UI from the reddi-ui catalog${c ? ` (${c})` : ""}` : ""} and sent it to your browser: report ready`;
}

export function initialNodes(): Record<NodeId, NodeState> {
  const n = (lines: string[] = []): NodeState => ({ status: "idle", lines });
  return { hub: n(), market: n(), liquidity: n(), safety: n(), composer: n(), coingecko: n(), solana: n(), browser: n() };
}

export interface FlowState {
  nodes: Record<NodeId, NodeState>;
  chargedUsdc: number;
  coingeckoCalls: number;
  finished?: { ok: boolean; error?: string };
  settlement?: string;
  data?: string;
  asset?: string;
  quote?: string;
  /** "stock" for a tokenized stock comparison (issue #57): no specialist is hired. */
  kind?: "token" | "stock";
  mintReads?: number;
  /** What the plan asked each specialist for (plan.quoted), shown while riding the beam (#102). */
  asks?: Partial<Record<"market" | "liquidity" | "safety" | "composer", string>>;
  /** Set once the Researcher has handed the composed brief to the browser (#87). */
  delivered?: { answers: number; sentences: number; figures: number; format: "view" | "markdown" };
}

/** State of every node after the first `count` events. */
export function fold(events: Stamped[], count = events.length): FlowState {
  const s: FlowState = { nodes: initialNodes(), chargedUsdc: 0, coingeckoCalls: 0 };
  for (const e of events.slice(0, count)) {
    switch (e.type) {
      case "run.started":
        s.settlement = e.settlement;
        s.data = e.data;
        s.kind = e.kind ?? "token";
        s.nodes.hub.status = "busy";
        if (s.kind === "stock") {
          s.asset = `Tokenized stock: ${e.query}`;
          for (const a of AGENTS) s.nodes[a].lines = ["not hired for a stock comparison"];
        }
        break;
      case "mint.read":
        s.mintReads = (s.mintReads ?? 0) + 1;
        s.nodes.solana.status = e.found ? "done" : "failed";
        s.nodes.solana.lines = [`${s.mintReads} mint account${s.mintReads === 1 ? "" : "s"} read`, "mainnet, no payment"];
        break;
      case "wrappers.compared":
        s.asset = `${e.name}${e.symbol ? ` (${e.symbol})` : ""}: ${e.wrappers.length} Solana wrapper${e.wrappers.length === 1 ? "" : "s"}`;
        s.nodes.hub.lines = [`${e.passed} wrapper line(s) checked${e.withheld ? `, ${e.withheld} withheld` : ""}`, e.closest ? `closest: ${e.closest}` : "no closest wrapper"];
        break;
      case "asset.confirmed":
        s.asset = `${e.name} (${e.symbol}) ${short(e.mint)}`;
        break;
      case "plan.quoted":
        s.quote = e.quoteUsdc;
        s.asks = {};
        for (const st of e.steps) {
          if (st.role === "safety_deep") s.asks.safety = `${s.asks.safety ?? "authorities and holders"}, plus a deep pass because ${st.reason}`;
          else if (st.role === "market" || st.role === "liquidity" || st.role === "safety" || st.role === "composer") s.asks[st.role] = s.asks[st.role] ? `${st.reason}, ${s.asks[st.role]}` : st.reason;
        }
        s.nodes.hub.lines = [`quote ${e.quoteUsdc} USDC`, ...e.decisions.slice(0, 1)];
        break;
      case "coingecko.call":
        s.coingeckoCalls += 1;
        s.nodes.coingecko.status = e.status < 400 ? "done" : "failed";
        s.nodes.coingecko.lines = [`${s.coingeckoCalls} call${s.coingeckoCalls === 1 ? "" : "s"}`];
        break;
      case "budget.opened":
        s.nodes.solana.status = "busy";
        s.nodes.solana.lines = [`Budget ${short(e.budget, 4)}`, `${e.totalUsdc} ${e.currency} locked`];
        break;
      case "budget.closed":
        s.nodes.solana.status = "done";
        s.nodes.solana.lines = [...s.nodes.solana.lines.slice(0, 1), "closed"];
        break;
      case "budget.kept":
        s.nodes.solana.status = "done";
        s.nodes.solana.lines = [...s.nodes.solana.lines.slice(0, 1), "open for Go deeper"];
        break;
      case "specialist.request":
        s.nodes[e.role].status = "busy";
        s.nodes[e.role].lines = ["working…"];
        break;
      case "specialist.response": {
        const paid = e.provider !== "local-fixture";
        s.nodes[e.role].status = e.status === 200 ? "done" : "failed";
        if (e.status === 200 && paid) s.chargedUsdc += Number(e.costUsdc);
        s.nodes[e.role].lines =
          e.status !== 200
            ? ["failed, not charged"]
            : paid
              ? [`${e.costUsdc} USDC`, e.receiptVerified ? "receipt verified" : "receipt NOT verified", `${(e.ms / 1000).toFixed(1)} s`]
              : ["synthetic answer", "no charge"];
        break;
      }
      case "findings.checked": {
        const n = s.nodes[e.role];
        if (specialistFailed(e)) {
          n.status = "failed";
          n.lines = [...n.lines, "no usable findings"];
        } else if (e.withheld > 0) {
          if (n.status !== "failed") n.status = "caught";
          n.lines = [...n.lines, `${e.passed} passed · checker caught ${e.withheld}`];
        } else {
          n.lines = [...n.lines, `${e.passed} passed`];
        }
        break;
      }
      case "crosscheck.done": {
        const parts = [`${e.aligned} aligned`, e.drift ? `${e.drift} drift` : "", e.conflict ? `${e.conflict} conflict` : ""].filter(Boolean);
        s.nodes.hub.lines = [...s.nodes.hub.lines.slice(0, 1), `cross-check ${e.role}: ${parts.join(" · ")}`];
        break;
      }
      case "keys.traced": {
        s.nodes.hub.lines = [...s.nodes.hub.lines.slice(0, 1), `control keys: ${e.exposedKeys} Ed25519 · fewest ${e.minForged}`];
        break;
      }
      case "summary.checked": {
        const failed = e.status !== "ok" && (e.failed ?? e.reasons.some((r) => /unavailable|not valid summary JSON|call failed/.test(r)));
        s.nodes.composer.status = e.status === "ok" ? "done" : failed ? "failed" : "caught";
        s.nodes.composer.lines = [...s.nodes.composer.lines, e.status === "ok" ? "summary passed" : failed ? "no usable summary" : "checker caught the summary"];
        break;
      }
      case "run.finished":
        s.finished = { ok: e.ok, ...(e.error ? { error: e.error } : {}) };
        s.nodes.hub.status = e.ok ? "done" : "failed";
        s.nodes.hub.lines = [e.ok ? (s.kind === "stock" ? "comparison ready" : "brief ready") : "run failed", s.kind === "stock" ? "nothing paid" : `charged ${e.totalChargedUsdc} USDC`];
        for (const a of AGENTS) if (s.nodes[a].status === "busy") s.nodes[a].status = "failed";
        if (!e.ok) s.nodes.browser.lines = ["no brief sent"];
        if (s.nodes.composer.status === "idle" && s.settlement === "none") s.nodes.composer.lines = ["paid runs only"];
        break;
      case "brief.delivered":
        s.delivered = { answers: e.answers, sentences: e.sentences, figures: e.figures, format: e.format };
        s.nodes.hub.lines = [s.kind === "stock" ? "comparison composed" : "brief UI composed", ...s.nodes.hub.lines.slice(1, 2)];
        s.nodes.browser.status = "done";
        s.nodes.browser.lines =
          e.format === "view" && (e.answers || e.figures)
            ? ["report ready", [e.answers ? plural(e.answers, "answer") : "", e.figures ? plural(e.figures, "figure") : ""].filter(Boolean).join(" · ")]
            : ["report ready"];
        break;
    }
  }
  return s;
}

/**
 * A specialist that gave no usable answer at all. Runs stored before the event
 * carried `failed` are recognised by the failure notes the specialists write.
 */
export function specialistFailed(e: { passed: number; reasons: string[]; failed?: boolean }): boolean {
  if (e.failed !== undefined) return e.failed;
  return e.passed === 0 && e.reasons.some((r) => /specialist (unavailable|output was not valid)|call failed/.test(r));
}

export function networkLabel(s: Pick<FlowState, "settlement" | "data" | "kind">): string {
  if (!s.data || !s.settlement) return "Waiting for run details…";
  if (s.kind === "stock")
    return s.data === "coingecko-live"
      ? "Tokenized stock comparison · Data: CoinGecko live RWA data, mint accounts read from Solana mainnet · No agents hired, nothing paid"
      : "Tokenized stock comparison · Data: recorded synthetic CoinGecko RWA fixtures and mint accounts · No agents hired, nothing paid";
  const settle = s.settlement === "solana-devnet" ? "Settlement: Solana devnet (test USDC)" : s.settlement === "solana-mainnet-beta" ? "Settlement: Solana mainnet" : "Settlement: none (synthetic run, nothing paid)";
  const data = s.data === "coingecko-live" ? "Data: CoinGecko live, Solana mainnet tokens" : "Data: recorded synthetic CoinGecko fixtures";
  return `${settle} · ${data} · Inference: free models`;
}

/** Official brand marks (public/brand), shown on the CoinGecko and Solana nodes in both flow views. */
export const LOGO: Partial<Record<NodeId, string>> = { coingecko: "/brand/coingecko-symbol.svg", solana: "/brand/solana-logomark.svg" };

/**
 * Who each agent is. The Researcher is ours: it runs the CoinGecko workflow and checks
 * every figure. The specialists are hired per run through the Reddi Agent Protocol and
 * can be swapped for better agents without changing the Researcher's workflow.
 */
export const ROLE: Partial<Record<NodeId, { tag: string; kind: "ours" | "rap" }>> = {
  hub: { tag: "Our agent", kind: "ours" },
  market: { tag: "Hired via RAP · swappable", kind: "rap" },
  liquidity: { tag: "Hired via RAP · swappable", kind: "rap" },
  safety: { tag: "Hired via RAP · swappable", kind: "rap" },
  composer: { tag: "Hired via RAP · swappable", kind: "rap" },
};


/**
 * Each specialist's identity in the flow views (#102 follow-up): a name, an accent colour
 * that is not a status colour, and one line on what the role does in every run.
 */
export const SPECIALIST: Record<"market" | "liquidity" | "safety" | "composer", { name: string; colour: string; job: string }> = {
  market: { name: "Market specialist", colour: "#ff7ac6", job: "reads price, volume, supply and FDV evidence" },
  liquidity: { name: "Liquidity specialist", colour: "#2ee6d6", job: "reads pool depth, volume and trade counts" },
  safety: { name: "Safety specialist", colour: "#e6edf7", job: "reads authorities, who holds the control keys, and holder concentration" },
  composer: { name: "Composer", colour: "#b79bff", job: "writes the summary from the findings that passed the checker" },
};

const isSpecialist = (r: string): r is keyof typeof SPECIALIST => r in SPECIALIST;

/**
 * One plain sentence on what a hop is doing and why, for the ride-the-beam caption (#102).
 * Built only from the event and the run's own plan; null for events that are not hops.
 */
export function explain(e: Stamped, s: FlowState): string | null {
  switch (e.type) {
    case "specialist.request": {
      const sp = SPECIALIST[e.role];
      const ask = s.asks?.[e.role];
      return `Hiring the ${sp.name} through the Reddi Agent Protocol${ask ? ` for ${ask}` : ""}. It ${sp.job}, and every sentence it writes must cite that evidence.`;
    }
    case "specialist.response": {
      const sp = SPECIALIST[e.role];
      if (e.status !== 200) return `The ${sp.name} failed, so nothing is charged and its section is left out of the brief.`;
      if (e.provider === "local-fixture") return `The ${sp.name} answered (synthetic run, no charge). The Researcher now checks every sentence against the evidence.`;
      return `The ${sp.name} answered in ${(e.ms / 1000).toFixed(1)} s: ${e.outputTokens} tokens, paid ${e.costUsdc} USDC from the Budget, receipt ${e.receiptVerified ? "verified" : "NOT verified"}. The Researcher now checks every sentence against the evidence.`;
    }
    case "coingecko.call": {
      const forWhom = e.role === "planner" ? "to plan the run" : isSpecialist(e.role) ? `for the ${SPECIALIST[e.role].name}'s evidence pack` : "";
      return `Fetching ${endpointLabel(e.endpoint)} from the CoinGecko API ${forWhom}${e.x402 ? `, paid ${e.x402.amountUsdc} USDC over x402` : ""}${e.status >= 400 ? ` (HTTP ${e.status}, not used)` : ""}.`;
    }
    case "budget.opened":
      return `Locking ${e.totalUsdc} ${e.currency} in a Budget escrow on Solana. Specialists are paid from it per call, against signed receipts.`;
    case "budget.closed":
      return "Closing the Budget on Solana: unspent USDC returns to the buyer.";
    case "budget.kept":
      return `Keeping the Budget open so you can pay a specialist to go deeper. Press Finalise to close it; it closes by itself after ${e.idleCloseMinutes} minutes with no question.`;
    case "mint.read":
      return `Reading the token's mint account directly from Solana mainnet${e.found ? "" : " (not found)"}. No payment.`;
    case "brief.delivered":
      return "Handing the composed, fully checked brief to your browser.";
    default:
      return null;
  }
}
