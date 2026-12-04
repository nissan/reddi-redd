#!/usr/bin/env node
/**
 * npm run demo                      keyless synthetic fixture walk-through
 * npm run demo -- --query ACME      search, list candidates, stop for confirmation
 * npm run demo -- --query ACME --select 2
 * npm run demo -- --mint <address>  skip name search
 * npm run demo -- --live ...        use COINGECKO_API_KEY (COINGECKO_PLAN=demo|pro)
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { renderMarkdown } from "../brief.ts";
import { CoinGeckoClient } from "../evidence/coingecko.ts";
import { FixtureTransport, HttpTransport, type Plan, type Transport } from "../evidence/transport.ts";
import { confirm, resolve } from "../mapping.ts";
import { runBrief } from "../run.ts";
import { DEVNET_FLOOR } from "../tariff.ts";

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(here, "..", "..", "fixtures", "coingecko");

const { values } = parseArgs({
  options: {
    live: { type: "boolean", default: false },
    fixture: { type: "boolean", default: false },
    query: { type: "string" },
    mint: { type: "string" },
    select: { type: "string" },
    budget: { type: "string", default: "1" },
    out: { type: "string" },
    json: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help) {
  console.log(`Usage: npm run demo -- [options]

  (no options)          synthetic fixture walk-through: search ACME, confirm candidate 1
  --query <name>        search Solana pools by name and list candidates
  --select <n>          confirm candidate n
  --mint <address>      confirm a mint directly, skipping name search
  --live                use CoinGecko with COINGECKO_API_KEY (COINGECKO_PLAN=demo|pro)
  --budget <usdc>       Budget available for this brief (default 1)
  --out <file>          also write the brief to a file
  --json                print the brief as JSON
  -h, --help            show this help`);
  process.exit(0);
}

const scripted = !values.query && !values.mint;
const query = values.mint ?? values.query ?? "ACME";
const select = values.select ?? (scripted ? "1" : undefined);

let transport: Transport;
if (values.live) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    console.error("--live needs COINGECKO_API_KEY (see .env.example). Run without --live for the fixture demo.");
    process.exit(1);
  }
  transport = new HttpTransport(key, (process.env.COINGECKO_PLAN as Plan) ?? "demo");
} else {
  transport = new FixtureTransport(FIXTURES);
}
const client = new CoinGeckoClient(transport);
const log = (s: string) => console.error(s);

log(values.live ? "Mode: live CoinGecko" : "Mode: synthetic fixtures (no network, no keys)");
const res = await resolve(client, query);
if (res.kind === "needs_mint") {
  log(`No provider hired. ${res.reason}`);
  log("Re-run with --mint <address> to confirm the asset directly.");
  process.exit(3);
}
log(`Candidates for "${query}":`);
res.candidates.forEach((c, i) => {
  const top = c.pools[0];
  log(`  ${i + 1}. ${c.name} (${c.symbol}) mint ${c.mint} · ${c.pools.length} pool(s)${top ? `, deepest ${top.name} on ${top.dex}` : ""}`);
});
const pick = values.mint ? 1 : select ? Number(select) : undefined;
if (!pick) {
  log("Confirm one with --select <n> or --mint <address>. No provider is hired before confirmation.");
  process.exit(2);
}
const candidate = res.candidates[pick - 1];
if (!candidate) {
  log(`No candidate ${pick}.`);
  process.exit(2);
}
if (scripted) log(`Demo script confirms candidate ${pick} (pass --select to choose yourself).`);
const asset = await confirm(client, candidate, values.mint ? "mint" : "selection");
const budgetMicro = Math.round(Number(values.budget) * 1e6);
const brief = await runBrief(client, asset, { rates: DEVNET_FLOOR, budgetMicro });
const md = renderMarkdown(brief);
if (values.out) writeFileSync(values.out, values.json ? JSON.stringify(brief, null, 2) : md);
process.stdout.write(values.json ? JSON.stringify(brief, null, 2) + "\n" : md);
log(`CoinGecko requests this run: ${client.requests.length} (de-duplicated)`);
