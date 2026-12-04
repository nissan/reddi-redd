import type { CheckedFinding } from "./claims.ts";
import type { ConfirmedAsset, EvidencePack, Observation } from "./evidence/types.ts";
import type { Plan } from "./planner.ts";
import { formatUsdc } from "./tariff.ts";

export interface Brief {
  asset: ConfirmedAsset;
  plan: Plan;
  sections: Array<{ role: string; findings: CheckedFinding[] }>;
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
  for (const s of b.sections) {
    L.push("", `## ${s.role[0]!.toUpperCase()}${s.role.slice(1)}`);
    for (const f of s.findings) {
      if (f.status === "ok") L.push(`- ${f.text}`);
      else L.push(`- _Withheld by the claim checker: ${f.reasons.join("; ")}._`);
    }
  }
  L.push("", "## Evidence");
  for (const p of b.packs) for (const o of p.observations) L.push(sourceLine(o));
  L.push("", "Data provided by [CoinGecko](https://www.coingecko.com/en/api) and GeckoTerminal.");
  return L.join("\n") + "\n";
}
