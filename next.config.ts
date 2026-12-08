import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  typescript: { tsconfigPath: "tsconfig.web.json" },
  // The Solana and RAP libraries load as published, not bundled.
  serverExternalPackages: ["@solana/web3.js", "@solana/kit", "@redditech/x402-solana", "@redditech/agent-protocol", "@x402/svm", "@x402/core", "@x402/fetch", "pg"],
  // Synthetic runs read the recorded CoinGecko fixtures at runtime.
  outputFileTracingIncludes: { "/api/**": ["./fixtures/coingecko/**", "./fixtures/rwa/**"] },
};

export default config;
