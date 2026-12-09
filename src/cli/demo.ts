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
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { Keypair } from "@solana/web3.js";
import { renderMarkdown, type Brief } from "../brief.ts";
import type { ConfirmedAsset } from "../evidence/types.ts";
import type { RapNetwork } from "../rap/budget.ts";
import type { Recording } from "../verify/recording.ts";
import { CoinGeckoClient } from "../evidence/coingecko.ts";
import { FixtureTransport, HttpTransport, type Plan, type Transport } from "../evidence/transport.ts";
import { confirm, resolve } from "../mapping.ts";
import { EventLog } from "../events.ts";
import { runLocalBrief, runPaidBrief, watchCoinGecko } from "../runner.ts";
import { FixtureMintReader, RpcMintReader } from "../equity/mint.ts";
import { FixtureSources, HttpSources, type IndependentSources } from "../verify/sources.ts";
import { equityPack } from "../equity/pack.ts";
import { renderEquity } from "../equity/render.ts";
import { policyFromEnv, X402Transport } from "../evidence/x402.ts";
import { ExactSvmScheme } from "@x402/svm";
import { createKeyPairSignerFromBytes } from "@solana/kit";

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
    events: { type: "string" },
    record: { type: "string" },
    rap: { type: "string" },
    network: { type: "string", default: "devnet" },
    "max-budget": { type: "string", default: "1" },
    stock: { type: "string" },
    x402: { type: "boolean", default: false },
    "drift-bps": { type: "string", default: "100" },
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
  --events <file>       also write the run's event stream (JSON lines) for the flow view and replay
  --rap <origin>        hire the REDD providers at this origin (e.g. https://redd-providers.vercel.app),
                        paying from a new RAP Budget opened by BUYER_KEYPAIR_PATH's wallet
  --network <net>       devnet (default) or mainnet, for --rap
  --record <file>       with --rap, write the run's recording (brief, signed receipts, exact
                        request/response bytes, public addresses only) for npm run verify
  --max-budget <usdc>   the most the Budget may lock (default 1)
  --stock <rwa-id>      tokenized stock brief: compare every Solana wrapper of a CoinGecko RWA
                        (fixtures: acme-corp, initech, globex; live: e.g. the id from /rwas/list).
                        Live mint accounts are read from SOLANA_RPC_URL (default mainnet-beta public RPC)
  --drift-bps <n>       after-hours drift warning threshold for --stock (default 100)
  --x402                with --stock --live: buy x402-served CoinGecko endpoints per call in mainnet USDC
                        from REDD_X402_KEYPAIR_PATH's wallet. Needs REDD_X402_MAX_TOTAL_USDC set by the
                        owner; REDD_X402_MAX_PER_CALL_USDC (default 0.005), REDD_X402_MAX_CALLS (default 10),
                        REDD_X402_KILL=1 stops all payments
  -h, --help            show this help`);
  process.exit(0);
}

const scripted = !values.query && !values.mint;
const query = values.mint ?? values.query ?? "ACME";
const select = values.select ?? (scripted ? "1" : undefined);

if (values.stock) {
  await stockBrief(values.stock);
  process.exit(0);
}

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
const events = new EventLog();
watchCoinGecko(client, events.emit);
events.emit({
  type: "run.started",
  mode: values.live ? "live" : "fixture",
  settlement: values.rap ? (values.network === "mainnet" ? "solana-mainnet-beta" : "solana-devnet") : "none",
  data: values.live ? "coingecko-live" : "coingecko-fixture",
  query,
});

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
events.emit({ type: "asset.confirmed", mint: asset.mint, name: asset.name, symbol: asset.symbol });
const budgetMicro = Math.round(Number(values.budget) * 1e6);
let brief: Brief;
if (values.rap) {
  brief = await paidBrief(values.rap, asset);
} else {
  brief = await runLocalBrief(client, asset, events.emit, budgetMicro, sources());
}
if (values.events) writeFileSync(values.events, events.events.map((e) => JSON.stringify(e)).join("\n") + "\n");
const md = renderMarkdown(brief);
if (values.out) writeFileSync(values.out, values.json ? JSON.stringify(brief, null, 2) : md);
process.stdout.write(values.json ? JSON.stringify(brief, null, 2) + "\n" : md);
log(`CoinGecko requests this run: ${client.requests.length} (de-duplicated)`);

async function paidBrief(origin: string, asset: ConfirmedAsset): Promise<Brief> {
  const network: RapNetwork = values.network === "mainnet" ? "solana-mainnet-beta" : "solana-devnet";
  const keyPath = (process.env.BUYER_KEYPAIR_PATH ?? "").replace(/^~(?=\/)/, homedir());
  if (!keyPath) throw new Error("--rap needs BUYER_KEYPAIR_PATH (the researcher's wallet keypair file)");
  const rpcUrl = process.env.SOLANA_RPC_URL ?? (network === "solana-devnet" ? "https://api.devnet.solana.com" : "");
  if (!rpcUrl) throw new Error("mainnet needs SOLANA_RPC_URL");
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf8")) as number[]));
  const maxTotal = BigInt(Math.round(Number(values["max-budget"]) * 1e6));
  const record = values.record ? (r: Recording) => writeFileSync(values.record!, JSON.stringify(r, null, 2) + "\n") : undefined;
  return runPaidBrief({ client, asset, origin, network, rpcUrl, payer, maxTotal, emit: events.emit, log, record, sources: sources() });
}

/** Independent sources for the cross-check (#99): live with --live (mainnet RPC for reads), else the synthetic fixtures. */
function sources(): IndependentSources {
  if (!values.live) return new FixtureSources(join(here, "..", "..", "fixtures", "crosscheck"));
  return new HttpSources({ rpcUrl: process.env.REDD_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com", ...(process.env.JUPITER_API_KEY ? { jupiterApiKey: process.env.JUPITER_API_KEY } : {}), ...(process.env.PYTH_HERMES_URL ? { pythUrl: process.env.PYTH_HERMES_URL } : {}), ...(process.env.PYTH_API_KEY ? { pythApiKey: process.env.PYTH_API_KEY } : {}) });
}

async function stockBrief(rwaId: string): Promise<void> {
  const RWA = join(here, "..", "..", "fixtures", "rwa");
  let t: Transport;
  let reader;
  if (values.live) {
    const key = process.env.COINGECKO_API_KEY;
    if (!key) {
      console.error("--live needs COINGECKO_API_KEY (see .env.example).");
      process.exit(1);
    }
    t = new HttpTransport(key, (process.env.COINGECKO_PLAN as Plan) ?? "demo");
    if (values.x402) t = await x402Transport(t);
    reader = new RpcMintReader(process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com");
  } else {
    const manifest = JSON.parse(readFileSync(join(RWA, "index.json"), "utf8")) as { retrievedAt: string };
    t = new FixtureTransport(RWA);
    reader = new FixtureMintReader(RWA, true, manifest.retrievedAt);
  }
  const c = new CoinGeckoClient(t);
  console.error(values.live ? "Mode: live CoinGecko + Solana mainnet mint accounts" : "Mode: synthetic tokenized stock fixtures (no network, no keys)");
  const r = await equityPack(c, reader, rwaId, { driftThresholdBps: Number(values["drift-bps"]) });
  const md = renderEquity(r);
  if (values.out) writeFileSync(values.out, values.json ? JSON.stringify(r, null, 2) : md);
  process.stdout.write(values.json ? JSON.stringify(r, null, 2) + "\n" : md);
  console.error(`CoinGecko requests this run: ${c.requests.length} (de-duplicated)`);
  if (t instanceof X402Transport)
    console.error(`x402: ${t.ledger.calls} paid call(s), ${(Number(t.ledger.spentMicro) / 1e6).toFixed(6)} USDC; ${t.ledger.payments.map((p) => p.transaction ?? "(no tx reported)").join(", ") || "no payments"}`);
}

async function x402Transport(fallback: Transport): Promise<X402Transport> {
  if (!process.env.REDD_X402_MAX_TOTAL_USDC) {
    console.error("--x402 spends mainnet USDC. Set REDD_X402_MAX_TOTAL_USDC to the owner's approved ceiling first.");
    process.exit(1);
  }
  const keyPath = (process.env.REDD_X402_KEYPAIR_PATH ?? "").replace(/^~(?=\/)/, homedir());
  if (!keyPath) {
    console.error("--x402 needs REDD_X402_KEYPAIR_PATH (a dedicated payer wallet keypair file, never committed).");
    process.exit(1);
  }
  const signer = await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf8")) as number[]));
  const policy = policyFromEnv();
  console.error(`x402 payer ${signer.address}; ceiling ${process.env.REDD_X402_MAX_TOTAL_USDC} USDC, ${policy.maxCalls} calls max`);
  return new X402Transport({
    scheme: new ExactSvmScheme(signer, process.env.SOLANA_RPC_URL ? { rpcUrl: process.env.SOLANA_RPC_URL } : undefined),
    policy,
    fallback,
  });
}
