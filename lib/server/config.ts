import "server-only";
import { join } from "node:path";
import { Keypair } from "@solana/web3.js";
import { CoinGeckoClient } from "../../src/evidence/coingecko.ts";
import { FixtureTransport, HttpTransport, type Plan } from "../../src/evidence/transport.ts";

export type Mode = "live" | "fixture";

export const FIXTURES = join(process.cwd(), "fixtures", "coingecko");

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
