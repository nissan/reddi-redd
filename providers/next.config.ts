import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Loaded by Node as published: the kit and its Solana libraries are not bundled.
  serverExternalPackages: ["@redditech/provider-kit", "pg"],
};

export default config;
