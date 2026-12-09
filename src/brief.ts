import type { CheckedFinding, CheckedSummary } from "./claims.ts";
import type { ConfirmedAsset, EvidencePack, Observation } from "./evidence/types.ts";
import type { Plan } from "./planner.ts";
import type { CrossCheck } from "./verify/crosscheck.ts";
import { formatUsdc } from "./tariff.ts";

export interface Payment {
  role: string;
  provider: string;
  status: number;
  inputTokens: number;
  outputTokens: number;
  /** What the provider charged this call, as a decimal string in the Budget's currency (e.g. "0.000121"). */
  cost: string;
  receiptVerified: boolean;
  /**
   * The provider-signed receipt as canonical bytes plus its ed25519 signature, so a
   * reader can verify it in the browser against the provider's key (#42).
   */
  receipt?: SignedReceipt;
}

export interface SignedReceipt {
  canonical: string;
  /** Base64 ed25519 signature over the UTF-8 canonical bytes. */
  signature: string;
  /** The provider's published key (its payee wallet), base58. */
  providerId: string;
}

export interface PaymentRecord {
  network: "solana-devnet" | "solana-mainnet-beta";
  budget: string;
  openSignature: string;
  closeSignature?: string;
  total: string;
  currency: string;
  calls: Payment[];
}

export interface Brief {
  payments?: PaymentRecord;
  asset: ConfirmedAsset;
  plan: Plan;
  /** crossCheck: how each CoinGecko figure in the role's pack compared with an independent source (#99). */
  sections: Array<{ role: string; findings: CheckedFinding[]; crossCheck?: CrossCheck[] }>;
  /** The composer's checked summary, when a composer was hired. */
  summary?: CheckedSummary;
  packs: EvidencePack[];
  synthetic: boolean;
}

function sourceLine(o: Observation): string {
  const q = Object.entries(o.source.query).map(([k, v]) => `${k}=${v}`).join("&");
  const where = o.derivation ? `derived: ${o.derivation.formula} (${o.derivation.rounding})` : `${o.source.endpoint}${q ? "?" + q : ""} ${o.source.pointer}`;
  const val = o.value === null ? `unavailable (${o.coverage})` : `${String(o.value)} ${o.unit}`;
  return `- **[${o.id}]** ${o.metric} = ${val} · ${where} · retrieved ${o.source.retrievedAt}${o.observedAt ? ` · observed ${o.observedAt}` : ""} · sha256 ${o.source.snapshotDigest.slice(0, 12)}${o.source.synthetic ? " · SYNTHETIC FIXTURE" : ""}`;
}

export function renderMarkdown(b: Brief): string {
  const L: string[] = [];
  L.push(`# Due-diligence brief: ${b.asset.name} (${b.asset.symbol})`);
  if (b.synthetic) L.push("", "> **Synthetic fixture run.** Every figure below comes from recorded synthetic responses for testing. None of it is live market data.");
  L.push("", `- Mint: \`${b.asset.mint}\` (Solana), confirmed by ${b.asset.confirmedBy} at ${b.asset.confirmedAt}`);
  L.push(`- Pools: ${b.asset.pools.map((p) => `${p.name} on ${p.dex} (${p.side})`).join("; ")}`);
  L.push(`- Quote: ${formatUsdc(b.plan.quoteMicro)} USDC for ${b.plan.steps.map((s) => s.role).join(", ")}`);
  for (const d of b.plan.decisions) L.push(`- Planner: ${d}`);
  if (b.summary) {
    L.push("", "## Summary");
    if (b.summary.status === "ok") {
      L.push("", b.summary.text);
      if (b.summary.openQuestions.length) {
        L.push("", "Check next:");
        for (const q of b.summary.openQuestions) L.push(`- ${q}`);
      }
    } else L.push(`- _Summary withheld: ${b.summary.reasons.join("; ")}._`);
  }
  for (const s of b.sections) {
    L.push("", `## ${s.role[0]!.toUpperCase()}${s.role.slice(1)}`);
    for (const f of s.findings) {
      if (f.status === "ok") L.push(`- ${f.text}${confidenceNote(f)}`);
      else if (!f.text) L.push(`- _Withheld: ${f.reasons.join("; ")}._`);
      else L.push(`- _Withheld by the claim checker: ${f.reasons.join("; ")}._`);
    }
  }
  const checks = b.sections.flatMap((s) => s.crossCheck ?? []);
  if (checks.length) {
    L.push("", "## Cross-check against independent sources");
    L.push("", "CoinGecko is the primary source. The Researcher recomputed each figure it could from free independent sources; a finding citing a figure that drifts is marked, never removed.");
    for (const k of checks) L.push(`- ${crossCheckLine(k)}`);
  }
  if (b.payments) {
    const p = b.payments;
    const cluster = p.network === "solana-devnet" ? "?cluster=devnet" : "";
    const tx = (sig: string) => `[${sig.slice(0, 8)}…](https://explorer.solana.com/tx/${sig}${cluster})`;
    L.push("", "## Payments");
    L.push(`- Budget [\`${p.budget}\`](https://explorer.solana.com/address/${p.budget}${cluster}) on ${p.network}, ${(Number(p.total) / 1e6).toFixed(6)} ${p.currency} locked, opened ${tx(p.openSignature)}${p.closeSignature ? `, closed ${tx(p.closeSignature)}` : ""}`);
    for (const c of p.calls) {
      L.push(`- ${c.role}: ${c.status === 200 ? `${c.inputTokens} in / ${c.outputTokens} out tokens, charged ${Number(c.cost).toFixed(6)} ${p.currency}, receipt ${c.receiptVerified ? "verified (signed by provider, names this Budget)" : "NOT verified"}` : `failed (HTTP ${c.status}), not charged`} · provider \`${c.provider}\``);
    }
  }
  L.push("", "## Evidence");
  for (const p of b.packs) for (const o of p.observations) L.push(sourceLine(o));
  L.push("", "Data provided by [CoinGecko](https://www.coingecko.com/en/api) and GeckoTerminal.");
  if (checks.length) {
    const used = [...new Set(checks.flatMap((k) => k.source.split(" × ")).filter((x) => x !== "none"))];
    if (used.length) L.push(`Independent cross-checks: ${used.join("; ")}.`);
  }
  return L.join("\n") + "\n";
}

const fmt = (v: number | string | null) => (v === null ? "none" : typeof v === "number" ? String(v) : v);

/** One cross-check as the brief prints it. */
export function crossCheckLine(k: CrossCheck): string {
  const pool = k.poolAddress ? ` (pool ${k.poolAddress.slice(0, 6)}…)` : "";
  if (k.status === "unverified") return `${k.metric} [${k.observationId}]${pool}: **unverified**. ${k.note}`;
  const drift = k.drift !== undefined ? `, drift ${k.drift > 0 ? "+" : ""}${k.drift}${k.driftUnit === "percent" ? "%" : " points"}` : "";
  const cites = [k.independentId, k.driftId].filter(Boolean).map((id) => `[${id}]`).join(", ");
  return `${k.metric} [${k.observationId}]${pool} vs ${k.source}: **${k.status}**${drift} · CoinGecko ${fmt(k.coingecko)}, independent ${fmt(k.independent)}${cites ? ` ${cites}` : ""}. ${k.note}`;
}

function confidenceNote(f: CheckedFinding): string {
  const c = f.confidence;
  if (!c || c.level === "high" || c.level === "unchecked") return "";
  return ` _(${c.level} confidence: ${c.reasons.join("; ")})_`;
}
