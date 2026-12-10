/**
 * Deterministic specialists for the keyless demo. They write findings only from
 * evidence and bind every number to its observation, the same contract a model-backed
 * RAP specialist must meet before its output reaches the brief.
 */
import type { Finding } from "../claims.ts";
import type { EvidencePack, Observation } from "../evidence/types.ts";

function fmt(o: Observation): string {
  const v = o.value as number;
  if (o.unit === "USD") return v >= 1 ? `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${Number(v.toPrecision(4))}`;
  if (o.unit === "percent") return `${Number(v.toFixed(2))}%`;
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function num(pack: EvidencePack, metric: string): Observation | undefined {
  const o = pack.observations.find((x) => x.metric === metric);
  return o && typeof o.value === "number" ? o : undefined;
}

function claim(o: Observation) {
  return { observationId: o.id, value: o.value as number, unit: o.unit };
}

function sentence(parts: Array<[string, Observation | undefined]>, tail = ""): Finding | undefined {
  const used = parts.filter(([, o]) => o) as Array<[string, Observation]>;
  if (!used.length) return undefined;
  const text = used.map(([label, o]) => `${label} ${fmt(o)} [${o.id}]`).join(", ") + tail;
  return { text: text.charAt(0).toUpperCase() + text.slice(1) + ".", claims: used.map(([, o]) => claim(o)) };
}

function gaps(pack: EvidencePack): Finding[] {
  return pack.observations
    .filter((o) => o.coverage !== "present" && !(o.coverage === "null" && o.value !== null) && o.unit !== "authority")
    .map((o) => ({ text: `${o.metric.replace(/_/g, " ")}: unavailable (${o.coverage.replace(/_/g, " ")}) [${o.id}]. ${o.note ?? ""}`.trim(), claims: [] }));
}

function noMax(p: EvidencePack): Finding | undefined {
  const o = p.observations.find((x) => x.metric === "max_supply" && typeof x.value === "string");
  return o ? { text: `CoinGecko reports no maximum supply [${o.id}].`, claims: [] } : undefined;
}

/** Category names are quoted as CoinGecko lists them; digits inside a name are not figures (#80). */
function categories(p: EvidencePack): Finding | undefined {
  const o = p.observations.find((x) => x.metric === "coingecko_categories" && typeof x.value === "string");
  return o ? { text: `CoinGecko files it under ${(o.value as string).split("; ").join(", ")} [${o.id}].`, claims: [] } : undefined;
}

export function marketFindings(p: EvidencePack): Finding[] {
  return [
    sentence([["listed price", num(p, "price")], ["24h change", num(p, "price_change_24h")], ["24h volume", num(p, "volume_24h")], ["reported market cap", num(p, "market_cap")]]),
    sentence([["sample pool price", num(p, "pool_price")], ["pool 24h change", num(p, "pool_price_change_24h")]]),
    sentence([["circulating supply", num(p, "circulating_supply")], ["total supply", num(p, "total_supply")], ["max supply", num(p, "max_supply")], ["fully diluted valuation", num(p, "fully_diluted_valuation")]]),
    sentence([["circulating share of total supply", num(p, "circulating_share")]], "; CoinGecko gives no unlock schedule"),
    noMax(p),
    categories(p),
    ...gaps(p),
  ].filter(Boolean) as Finding[];
}

export function liquidityFindings(p: EvidencePack): Finding[] {
  const reserves = p.observations.filter((o) => o.metric === "pool_reserve" && typeof o.value === "number");
  const first = reserves[0];
  return [
    first ? { text: `The sample pool holds ${fmt(first)} [${first.id}]. ${first.note ?? ""}`.trim(), claims: [claim(first)] } : undefined,
    sentence([["its 24h volume is", num(p, "pool_volume_24h")], ["buys", num(p, "pool_buys_24h")], ["sells", num(p, "pool_sells_24h")]]),
    sentence([["returned pools hold", num(p, "returned_pools_reserve_total")]], " in whole-pool reserves (both sides) across the pools CoinGecko returned"),
    ...gaps(p),
  ].filter(Boolean) as Finding[];
}

export function safetyFindings(p: EvidencePack): Finding[] {
  const out: Finding[] = [];
  for (const metric of ["mint_authority", "freeze_authority"]) {
    const o = p.observations.find((x) => x.metric === metric);
    if (!o) continue;
    const label = metric.replace("_", " ");
    const power = metric === "mint_authority" ? "create more tokens" : "freeze holder accounts";
    if (o.value === "none") out.push({ text: `No ${label} is set [${o.id}].`, claims: [] });
    else if (o.value === "live") out.push({ text: `A ${label} is set [${o.id}]: whoever holds it can ${power}.`, claims: [] });
    else if (o.coverage === "present") out.push({ text: `A ${label} is set to ${String(o.value)} [${o.id}]: that key can ${power}.`, claims: [] });
  }
  const s = sentence([["reported holders", num(p, "holder_count")], ["top ten addresses hold", num(p, "top10_holder_share")], ["GeckoTerminal score", num(p, "gt_score")]]);
  if (s) out.push(s);
  const largest = num(p, "largest_holder_share");
  if (largest) out.push({ text: `The largest reported address holds ${fmt(largest)} [${largest.id}]. ${largest.note ?? ""}`.trim(), claims: [claim(largest)] });
  for (const metric of ["mint_authority", "freeze_authority"]) {
    const o = p.observations.find((x) => x.metric === metric);
    if (o && o.coverage !== "present" && o.coverage !== "null") out.push({ text: `${metric.replace("_", " ")}: unknown, not reported by the source [${o.id}].`, claims: [] });
  }
  out.push(...keyExposureFindings(p));
  out.push(...gaps(p).filter((f) => !/^(pq|control|cg pq|team) /.test(f.text)));
  return out;
}

/** Control keys and post-quantum exposure (#111): an exposure indicator, never a verdict. */
export function keyExposureFindings(p: EvidencePack): Finding[] {
  const out: Finding[] = [];
  const find = (m: string) => p.observations.find((o) => o.metric === m);
  const min = find("pq_min_forged_keys");
  const exposed = find("pq_exposed_keys");
  if (min && typeof min.value === "number" && exposed && typeof exposed.value === "number") {
    out.push({
      text: `Forging ${fmt(min)} Ed25519 signature(s) [${min.id}] would exercise one of this token's own controls; ${fmt(exposed)} Ed25519 wallet key(s) [${exposed.id}] stand behind them, and each address is its public key, already on-chain. This is an exposure indicator if Ed25519 is broken, not a prediction.`,
      claims: [claim(min), claim(exposed)],
    });
  } else if (min && min.value === "none") {
    out.push({ text: `No Ed25519 key holds a live control of this token itself [${min.id}]: its own powers are renounced or immutable.`, claims: [] });
  } else if (min) {
    out.push({ text: `Who holds some of this token's control keys was not determined [${min.id}], so its post-quantum exposure is unknown, not absent.`, claims: [] });
  }
  const pqs = p.observations.filter((o) => o.metric === "control_pq_signer");
  if (pqs.length) out.push({ text: `Some control keys sign through a post-quantum verifier (${pqs.map((o) => `${String(o.value)} [${o.id}]`).join(", ")}), so forging Ed25519 alone does not reach them; the verifiers are unaudited.`, claims: [] });
  const plan = find("team_pq_plan");
  if (plan?.value === "published") out.push({ text: `The issuer has published a post-quantum plan [${plan.id}]; see the cited statement for its scope.`, claims: [] });
  else if (plan?.value === "comment-only") out.push({ text: `The issuer has commented on post-quantum risk but announced no plan for this token [${plan.id}].`, claims: [] });
  else if (plan) out.push({ text: `No post-quantum plan from this token's team was found in the dated register [${plan.id}]; the network-level Solana plan still applies to holders' wallets.`, claims: [] });
  const news = find("cg_pq_news");
  if (news && typeof news.value === "number" && news.value > 0) out.push({ text: `CoinGecko News has ${fmt(news)} recent article(s) on this coin that mention post-quantum security [${news.id}]; a mention is not a plan.`, claims: [claim(news)] });
  const net = find("cg_pq_news_solana");
  if (net && typeof net.value === "number" && net.value > 0) out.push({ text: `CoinGecko News has ${fmt(net)} recent article(s) on Solana's post-quantum plans [${net.id}], which apply to every holder's wallet.`, claims: [claim(net)] });
  const prog = find("pq_min_forged_keys_programs");
  if (prog && typeof prog.value === "number") {
    out.push({ text: `A program this token depends on can be upgraded with ${fmt(prog)} Ed25519 signature(s) [${prog.id}]; that exposure is shared by every account on the program, not specific to this token.`, claims: [claim(prog)] });
  }
  return out;
}
