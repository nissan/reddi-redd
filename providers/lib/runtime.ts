/**
 * Per instance: one small pool, each provider built once on first use. A provider
 * that could not be built is not cached, so a fixed setting applies without a redeploy.
 */
import pg from "pg";
import { redactLogEvent, type PgPool } from "@redditech/provider-kit";
import { loadProvider, type Loaded, type ProviderName } from "./providers.ts";

let pool: PgPool | undefined;
const built = new Map<ProviderName, Loaded>();

function sharedPool(): PgPool | undefined {
  const url = process.env.PROVIDER_KIT_DATABASE_URL?.trim();
  if (!url) return undefined;
  pool ??= new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 }) as unknown as PgPool;
  return pool;
}

/** One JSON line per event, URLs redacted (an RPC URL carries its key). */
export const log = (event: Record<string, unknown>) => {
  console.log(JSON.stringify(redactLogEvent({ source: "redd-provider", ...event })));
};

export function provider(name: ProviderName): Loaded {
  const cached = built.get(name);
  if (cached) return cached;
  const loaded = loadProvider(name, process.env, sharedPool, log);
  if (loaded.ok) built.set(name, loaded);
  else log({ event: "provider_not_configured", provider: name, reason: loaded.message, alert: true });
  return loaded;
}
