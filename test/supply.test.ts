/** Issue #80: supply and sector from the contract response the market pack already fetches. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answers, RULES } from "../src/answers.ts";
import { checkFindings, checkSummary, type CheckedFinding } from "../src/claims.ts";
import { CoinGeckoClient } from "../src/evidence/coingecko.ts";
import { FixtureTransport, type Transport } from "../src/evidence/transport.ts";
import type { EvidencePack, Observation } from "../src/evidence/types.ts";
import { confirm, resolve } from "../src/mapping.ts";
import { marketPack } from "../src/packs.ts";
import { marketFindings } from "../src/specialists/fixture.ts";

const DIR = join(import.meta.dirname, "..", "fixtures", "coingecko");
const MINTS = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8")).mints as Record<string, string>;
const LISTED = MINTS.acme_protocol_listed!;
const MINT_ONLY = MINTS.acme_meme_mint_only!;

/** The fixture transport, with the contract response for the listed mint swapped for `contract`. */
function withContract(contract: unknown): CoinGeckoClient {
  const base = new FixtureTransport(DIR);
  const t: Transport = {
    get: async (path, query) => {
      const r = await base.get(path, query);
      return path === `/coins/solana/contract/${LISTED}` ? { ...r, body: contract } : r;
    },
  };
  return new CoinGeckoClient(t);
}

async function pack(c: CoinGeckoClient, mint: string): Promise<EvidencePack> {
  const r = await resolve(c, mint);
  if (r.kind !== "candidates") throw new Error("expected candidates");
  return marketPack(c, await confirm(c, r.candidates[0]!, "mint"));
}

const by = (p: EvidencePack, metric: string) => p.observations.find((o) => o.metric === metric);
const SUPPLY = ["circulating_supply", "total_supply", "max_supply", "fully_diluted_valuation", "circulating_share", "coingecko_categories"];

test("SC-037-01: a listed coin carries cited supply, FDV, categories and a derived circulating share", async () => {
  const p = await pack(new CoinGeckoClient(new FixtureTransport(DIR)), LISTED);
  assert.equal(by(p, "circulating_supply")!.value, 100_000_000);
  assert.equal(by(p, "total_supply")!.value, 400_000_000);
  assert.equal(by(p, "max_supply")!.value, 1_000_000_000);
  assert.equal(by(p, "fully_diluted_valuation")!.value, 168_520_000);
  assert.equal(by(p, "fully_diluted_valuation")!.source.pointer, "/market_data/fully_diluted_valuation/usd");
  const share = by(p, "circulating_share")!;
  assert.equal(share.value, 25);
  assert.deepEqual(share.derivation!.inputs, [by(p, "circulating_supply")!.id, by(p, "total_supply")!.id]);
  assert.equal(by(p, "coingecko_categories")!.value, "Decentralized Finance (DeFi); Solana Ecosystem; GMCI 30 Index");
  // Existing evidence IDs keep their meaning: the new observations come after them.
  assert.equal(by(p, "price")!.id, "M2");
  // The fixture specialist's findings on them all pass the checker, including "GMCI 30 Index".
  const checked = checkFindings(marketFindings(p), [p], LISTED);
  assert.ok(checked.every((f) => f.status === "ok"), JSON.stringify(checked.filter((f) => f.status !== "ok")));
  assert.ok(checked.some((f) => f.text.includes("GMCI 30 Index")));
  // No new endpoint: every supply and sector figure comes from the contract response the pack already used.
  for (const m of SUPPLY) assert.equal(by(p, m)!.source.endpoint, `/coins/solana/contract/${LISTED}`, m);
  const a = answers([p]);
  assert.match(a[0]!.points.map((x) => x.text).join(" "), /CoinGecko files it under: Decentralized Finance \(DeFi\), Solana Ecosystem, GMCI 30 Index\./);
  const safety = a.find((x) => x.key === "safety")!;
  assert.ok(safety.points.some((x) => /^25% of total supply circulates/.test(x.text) && !x.flag));
});

test("SC-037-02: a circulating share under 15% flags the safety answer and says no unlock schedule exists", async () => {
  const contract = JSON.parse(readFileSync(join(DIR, "contract-acmep.json"), "utf8"));
  contract.market_data.circulating_supply = 40_000_000; // 10% of 400M
  const p = await pack(withContract(contract), LISTED);
  assert.equal(by(p, "circulating_share")!.value, 10);
  assert.ok(10 < RULES.minCirculatingSharePct);
  const safety = answers([p]).find((x) => x.key === "safety")!;
  const point = safety.points.find((x) => x.flag && /Low float/.test(x.text))!;
  assert.ok(point, "low-float point present");
  assert.match(point.text, /only 10% of total supply circulates, under 15%/);
  assert.match(point.text, /no unlock schedule/);
  assert.deepEqual(point.ids, [by(p, "circulating_share")!.id]);
  assert.equal(safety.status, "caution");
});

test("SC-037-03: a null total supply derives no share and flags nothing; a null max supply is not zero", async () => {
  const contract = JSON.parse(readFileSync(join(DIR, "contract-acmep.json"), "utf8"));
  contract.market_data.total_supply = null;
  contract.market_data.max_supply = null;
  const p = await pack(withContract(contract), LISTED);
  assert.equal(by(p, "total_supply")!.coverage, "null");
  assert.equal(by(p, "total_supply")!.value, null);
  assert.equal(by(p, "circulating_share"), undefined);
  assert.equal(by(p, "max_supply")!.value, "no maximum reported");
  const safety = answers([p]).find((x) => x.key === "safety")!;
  assert.ok(!safety.points.some((x) => /circulat/.test(x.text)));
  // A contract response with no market_data at all adds no supply observations.
  const bare = await pack(withContract({ id: "acme-protocol-synthetic" }), LISTED);
  for (const m of SUPPLY) assert.equal(by(bare, m), undefined, m);
});

test("SC-037-04: digits inside a cited category name are not figures; any other number still is", () => {
  const cat: Observation = {
    id: "M9", chain: "solana", mint: LISTED, metric: "coingecko_categories", unit: "text", value: "Layer 1 (L1); Solana Ecosystem", coverage: "present",
    source: { endpoint: "/coins/solana/contract/x", query: {}, pointer: "/categories", retrievedAt: "t", snapshotDigest: "d".repeat(64), synthetic: true },
  };
  const packs: EvidencePack[] = [{ role: "market", mint: LISTED, observations: [cat] }];
  const [good] = checkFindings([{ text: "CoinGecko files it under Layer 1 (L1) and Solana Ecosystem [M9].", claims: [] }], packs, LISTED);
  assert.equal(good!.status, "ok", good!.reasons.join());
  const [bad] = checkFindings([{ text: "CoinGecko files it under Layer 1 (L1) [M9], one of 12 sectors.", claims: [] }], packs, LISTED);
  assert.equal(bad!.status, "withheld");
  assert.match(bad!.reasons.join(), /number 12 in text has no cited evidence/);
  // Without citing the category, the same digit is an uncited number.
  const [uncited] = checkFindings([{ text: "It is a Layer 1 (L1).", claims: [] }], packs, LISTED);
  assert.equal(uncited!.status, "withheld");
  // The composer summary follows the same rule.
  const passed: CheckedFinding[] = [{ ...good!, status: "ok", reasons: [] }];
  assert.equal(checkSummary({ text: "It sits in Layer 1 (L1) [M9].", openQuestions: [] }, passed, packs).status, "ok");
  assert.equal(checkSummary({ text: "It sits in Layer 1 (L1) [M9] with 7 rivals.", openQuestions: [] }, passed, packs).status, "withheld");
});

test("SC-037-05: an unlisted mint gets no supply or category observations and no low-float flag", async () => {
  const p = await pack(new CoinGeckoClient(new FixtureTransport(DIR)), MINT_ONLY);
  assert.equal(by(p, "coingecko_coin_id")!.coverage, "not_listed");
  for (const m of SUPPLY) assert.equal(by(p, m), undefined, m);
  const safety = answers([p]).find((x) => x.key === "safety")!;
  assert.ok(!safety.points.some((x) => /circulat|Low float/.test(x.text)));
});
