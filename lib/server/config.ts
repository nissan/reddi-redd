import "server-only";
import { join } from "node:path";
import { Keypair } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { FixtureMintReader, RpcMintReader, type MintReader } from "../../src/equity/mint.ts";
import { CoinGeckoClient } from "../../src/evidence/coingecko.ts";
import { FixtureTransport, HttpTransport, type Plan } from "../../src/evidence/transport.ts";
import { FixtureSources, HttpSources, type IndependentSources } from "../../src/verify/sources.ts";

export type Mode = "live" | "fixture";

export const FIXTURES = join(process.cwd(), "fixtures", "coingecko");
/** Synthetic tokenized stock fixtures (acme-corp, initech, globex) for synthetic stock runs. */
export const RWA_FIXTURES = join(process.cwd(), "fixtures", "rwa");
/** Synthetic independent-source responses for the synthetic ACME mints (#99). */
export const CROSSCHECK_FIXTURES = join(process.cwd(), "fixtures", "crosscheck");
const PUBLIC_MAINNET_RPC = "https://api.mainnet-beta.solana.com";

/** What this deployment can do. Live runs need every setting; synthetic runs need none. */
export function liveConfig() {
  const env = process.env;
  const missing = ["COINGECKO_API_KEY", "REDD_PROVIDERS_ORIGIN", "SOLANA_RPC_URL", "REDD_BUYER_KEYPAIR"].filter((k) => !env[k]);
  return {
    ready: missing.length === 0,
    missing,
    providersOrigin: env.REDD_PROVIDERS_ORIGIN ?? "",
    rpcUrl: env.SOLANA_RPC_URL ?? "",
    network: "solana-devnet" as const,
    dailyCap: Number(env.REDD_DAILY_RUN_CAP ?? "20"),
    /** Stock comparisons pay nothing but use CoinGecko credits and mainnet RPC reads. */
    stockDailyCap: Number(env.REDD_DAILY_STOCK_CAP ?? "100"),
    stockReady: Boolean(env.COINGECKO_API_KEY),
    maxBudgetMicro: BigInt(Math.round(Number(env.REDD_MAX_BUDGET_USDC ?? "0.1") * 1e6)),
    /** The most a run may quote and still start with no person accepting it (one-link runs, the agent API and MCP). */
    autoMaxUsdc: Number(env.REDD_AUTO_MAX_USDC ?? "0.01"),
  };
}

export function buyer(): Keypair {
  const raw = process.env.REDD_BUYER_KEYPAIR;
  if (!raw) throw new Error("REDD_BUYER_KEYPAIR is not set");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
}

export function coingecko(mode: Mode): CoinGeckoClient {
  if (mode === "fixture") return new CoinGeckoClient(new FixtureTransport(FIXTURES));
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("live mode needs COINGECKO_API_KEY");
  return new CoinGeckoClient(new HttpTransport(key, (process.env.COINGECKO_PLAN as Plan) ?? "demo"));
}

/** CoinGecko client for the tokenized stock comparison: live API, or the synthetic RWA fixtures. */
export function coingeckoRwa(mode: Mode): CoinGeckoClient {
  return mode === "fixture" ? new CoinGeckoClient(new FixtureTransport(RWA_FIXTURES)) : coingecko("live");
}

/** Mint accounts for the stock comparison: Solana mainnet (where the wrappers live), or the synthetic fixtures. */
export function mintReader(mode: Mode): MintReader {
  if (mode === "fixture") {
    const manifest = JSON.parse(readFileSync(join(RWA_FIXTURES, "index.json"), "utf8")) as { retrievedAt: string };
    return new FixtureMintReader(RWA_FIXTURES, true, manifest.retrievedAt);
  }
  return new RpcMintReader(process.env.REDD_MAINNET_RPC_URL || PUBLIC_MAINNET_RPC);
}

/**
 * Free sources independent of CoinGecko for the cross-check (#99): Jupiter, DexScreener, Pyth
 * and Solana mainnet RPC live, or recorded synthetic responses. No key is required;
 * JUPITER_API_KEY only raises Jupiter's rate limit. Each call gives up after 6 s.
 */
export function independentSources(mode: Mode): IndependentSources {
  if (mode === "fixture") return new FixtureSources(CROSSCHECK_FIXTURES);
  return new HttpSources({
    rpcUrl: process.env.REDD_MAINNET_RPC_URL || PUBLIC_MAINNET_RPC,
    timeoutMs: 6000,
    ...(process.env.JUPITER_API_KEY ? { jupiterApiKey: process.env.JUPITER_API_KEY } : {}),
    ...(process.env.PYTH_HERMES_URL ? { pythUrl: process.env.PYTH_HERMES_URL } : {}),
    ...(process.env.PYTH_API_KEY ? { pythApiKey: process.env.PYTH_API_KEY } : {}),
  });
}
