/**
 * Owner decision, 4 Dec 2026 (issue #1): token floor, no per-call minimum.
 * Devnet ADL rates are the floor. Mainnet ADL rates are the model's published
 * rate x 1.30, declared as a ceiling.
 */
export type Network = "solana-devnet" | "solana-mainnet-beta";

export interface Rates {
  currency: "USDC";
  inputPerMillion: number;
  outputPerMillion: number;
}

export const DEVNET_FLOOR: Rates = { currency: "USDC", inputPerMillion: 0.05, outputPerMillion: 0.1 };
export const MAINNET_MARKUP = 1.3;
export const MIN_BUDGET_USDC = 1;

export function mainnetRates(modelInputPerMillionUsd: number, modelOutputPerMillionUsd: number): Rates {
  const up = (x: number) => Math.max(Math.ceil(x * MAINNET_MARKUP * 1e6) / 1e6, 0);
  return {
    currency: "USDC",
    inputPerMillion: Math.max(up(modelInputPerMillionUsd), DEVNET_FLOOR.inputPerMillion),
    outputPerMillion: Math.max(up(modelOutputPerMillionUsd), DEVNET_FLOOR.outputPerMillion),
  };
}

/** USDC base units (micro-USDC), rounded up the way the RAP meter rounds a charge. */
export function chargeMicro(rates: Rates, inputTokens: number, outputTokens: number): number {
  const micro = (inputTokens * rates.inputPerMillion + outputTokens * rates.outputPerMillion); // per-million * tokens / 1e6 * 1e6
  return Math.ceil(micro - 1e-9);
}

export function formatUsdc(micro: number): string {
  return (micro / 1e6).toFixed(6);
}
