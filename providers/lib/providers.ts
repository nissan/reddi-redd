/**
 * The four Reddi-REDD specialists, each on its own path of one Vercel project
 * (pattern from RAP's apps/providers). The configs in ../config are reviewed
 * and public, prompts included, so a judge can read exactly what each paid
 * specialist is told. Per deployment, from the environment:
 *
 * - PROVIDERS_NETWORK: "devnet" (default) or "mainnet". One project per network.
 * - PROVIDERS_PUBLIC_ORIGIN: the https origin this project is served from.
 * - PROVIDER_KIT_DATABASE_URL (sensitive): Supabase Postgres, role provider_kit_app.
 * - <ROLE>_WALLET and <ROLE>_KEYPAIR (sensitive) per role, e.g. MARKET_WALLET.
 * - OPENROUTER_API_KEY (devnet) or OPENROUTER_MAINNET_API_KEY (mainnet, its own capped key).
 * - SOLANA_RPC_URL (sensitive; required on mainnet).
 *
 * A provider that is not fully set up answers 503 and charges nothing. The
 * mainnet configs keep their prices as placeholders until the model rates are
 * read live and multiplied by 1.30, so mainnet cannot start on a guessed price.
 */
import { createServerlessProvider, type PgPool, type ProviderConfigFile, type ServerlessProvider } from "@redditech/provider-kit";
import marketDevnet from "../config/market.devnet.json" with { type: "json" };
import marketMainnet from "../config/market.mainnet.json" with { type: "json" };
import liquidityDevnet from "../config/liquidity.devnet.json" with { type: "json" };
import liquidityMainnet from "../config/liquidity.mainnet.json" with { type: "json" };
import safetyDevnet from "../config/safety.devnet.json" with { type: "json" };
import safetyMainnet from "../config/safety.mainnet.json" with { type: "json" };
import composerDevnet from "../config/composer.devnet.json" with { type: "json" };
import composerMainnet from "../config/composer.mainnet.json" with { type: "json" };

export const PROVIDERS = {
  market: { prefix: "MARKET", devnet: marketDevnet, mainnet: marketMainnet },
  liquidity: { prefix: "LIQUIDITY", devnet: liquidityDevnet, mainnet: liquidityMainnet },
  safety: { prefix: "SAFETY", devnet: safetyDevnet, mainnet: safetyMainnet },
  composer: { prefix: "COMPOSER", devnet: composerDevnet, mainnet: composerMainnet },
} as const;

export type ProviderName = keyof typeof PROVIDERS;
export type Loaded = { ok: true; provider: ServerlessProvider } | { ok: false; message: string };
type Env = Record<string, string | undefined>;

export const isProviderName = (name: string): name is ProviderName => Object.hasOwn(PROVIDERS, name);

export function network(env: Env): "devnet" | "mainnet" | undefined {
  const value = env.PROVIDERS_NETWORK?.trim() || "devnet";
  return value === "devnet" || value === "mainnet" ? value : undefined;
}

export function origin(env: Env): string | undefined {
  const value = env.PROVIDERS_PUBLIC_ORIGIN?.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash || url.username || url.password) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

const PLACEHOLDER = /REPLACE_|SET_BY_ENVIRONMENT/;

/** The reviewed config for a role and network, with this deployment's wallet and address. */
export function configFor(name: ProviderName, env: Env): { ok: true; file: ProviderConfigFile } | { ok: false; message: string } {
  const net = network(env);
  if (!net) return { ok: false, message: 'PROVIDERS_NETWORK must be "devnet" or "mainnet"' };
  const base = origin(env);
  if (!base) return { ok: false, message: "PROVIDERS_PUBLIC_ORIGIN must be an https origin" };
  const entry = PROVIDERS[name];
  const wallet = env[`${entry.prefix}_WALLET`]?.trim();
  if (!wallet) return { ok: false, message: `${entry.prefix}_WALLET is not set` };
  const file = { ...(entry[net] as unknown as ProviderConfigFile), wallet, publicUrl: `${base}/${name}` } as ProviderConfigFile;
  if (PLACEHOLDER.test(JSON.stringify(file.price))) return { ok: false, message: `${name}.${net} price is still a placeholder` };
  return { ok: true, file };
}

export function loadProvider(name: ProviderName, env: Env, pool: () => PgPool | undefined, log?: (event: Record<string, unknown>) => void): Loaded {
  const cfg = configFor(name, env);
  if (!cfg.ok) return cfg;
  const db = pool();
  if (!db) return { ok: false, message: "PROVIDER_KIT_DATABASE_URL is not set" };
  return createServerlessProvider({
    file: cfg.file,
    env,
    pool: db,
    keyEnv: `${PROVIDERS[name].prefix}_KEYPAIR`,
    basePath: `/${name}`,
    ...(log ? { log } : {}),
  });
}
