import "server-only";
import { checkHoldings, readHoldings, SYNTHETIC_OWNER, SYNTHETIC_WALLET, MAX_BASELINES, type HoldingsCheck } from "../../src/holdings.ts";
import { coingecko, type Mode } from "./config.ts";

/** Public mainnet RPC unless the deployment sets its own; only getTokenAccountsByOwner is called. */
const PUBLIC_MAINNET = "https://api.mainnet-beta.solana.com";

/** A wallet check costs up to seven CoinGecko calls (six plus wallet balances, #113), so each server instance allows a few a minute. */
const WINDOW_MS = 60_000;
const PER_WINDOW = Number(process.env.REDD_HOLDINGS_PER_MINUTE ?? "6");
const g = globalThis as unknown as { __reddHoldings?: number[] };

export class HoldingsRefused extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * Check a wallet's holdings. Live reads Solana mainnet (read-only) and live CoinGecko;
 * synthetic uses a recorded wallet and fixtures. The address is used for this request only:
 * it is not stored or logged.
 */
export async function walletCheck(mode: Mode, owner: string): Promise<HoldingsCheck & { synthetic: boolean }> {
  if (mode === "fixture") return { ...(await checkHoldings(coingecko("fixture"), SYNTHETIC_WALLET, MAX_BASELINES, SYNTHETIC_OWNER)), synthetic: true };
  const now = Date.now();
  const recent = (g.__reddHoldings ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_WINDOW) throw new HoldingsRefused("Too many wallet checks in the last minute. Try again shortly.", 429);
  g.__reddHoldings = [...recent, now];
  let holdings;
  try {
    holdings = await readHoldings(process.env.REDD_MAINNET_RPC_URL || PUBLIC_MAINNET, owner);
  } catch {
    // The RPC URL may carry a key, so the error text is not passed on.
    throw new HoldingsRefused("Could not read this wallet from Solana mainnet right now. Try again shortly.", 502);
  }
  return { ...(await checkHoldings(coingecko("live"), holdings, MAX_BASELINES, owner)), synthetic: false };
}
