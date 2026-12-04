import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export interface ApiResponse {
  status: number;
  body: unknown;
  retrievedAt: string;
  digest: string;
  synthetic: boolean;
  /** Seconds the upstream asked us to wait, when it rate-limited. */
  retryAfter?: number;
}

export interface Transport {
  get(path: string, query?: Record<string, string>): Promise<ApiResponse>;
}

export function canonicalKey(path: string, query: Record<string, string> = {}): string {
  const qs = Object.keys(query)
    .sort()
    .map((k) => `${k}=${query[k]}`)
    .join("&");
  return qs ? `${path}?${qs}` : path;
}

export function digestOf(body: unknown): string {
  return createHash("sha256").update(JSON.stringify(body ?? null)).digest("hex");
}

export type Plan = "demo" | "pro";

/** Live CoinGecko REST over fetch. The key is sent as a header and never logged or recorded. */
export class HttpTransport implements Transport {
  private readonly base: string;
  private readonly header: string;
  constructor(
    private readonly apiKey: string,
    plan: Plan = "demo",
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {
    this.base = plan === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
    this.header = plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
  }

  async get(path: string, query: Record<string, string> = {}): Promise<ApiResponse> {
    const url = `${this.base}${path}${Object.keys(query).length ? "?" + new URLSearchParams(query) : ""}`;
    // Honour Retry-After once on 429, then report the denial (issue #6: no model or endpoint fallbacks).
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(url, { headers: { accept: "application/json", [this.header]: this.apiKey } });
      const retrievedAt = new Date().toISOString();
      const text = await res.text();
      let body: unknown = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = { unparsed: true };
      }
      const retryAfter = Number(res.headers.get("retry-after") ?? "") || undefined;
      if (res.status === 429 && attempt === 0) {
        await this.sleep(Math.min((retryAfter ?? 2) * 1000, 30_000));
        continue;
      }
      return { status: res.status, body, retrievedAt, digest: digestOf(body), synthetic: false, retryAfter };
    }
  }
}

interface FixtureEntry {
  status?: number;
  file?: string;
}

/**
 * Replays recorded responses. The fixture index maps canonical request keys to files.
 * A request with no recorded response is a 404, which keeps unknown lookups honest.
 */
export class FixtureTransport implements Transport {
  private readonly index: Record<string, FixtureEntry>;
  private readonly synthetic: boolean;
  private readonly retrievedAt: string;
  constructor(private readonly dir: string, opts: { retrievedAt?: string } = {}) {
    const manifest = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as {
      synthetic: boolean;
      retrievedAt: string;
      responses: Record<string, FixtureEntry>;
    };
    this.index = manifest.responses;
    this.synthetic = manifest.synthetic;
    this.retrievedAt = opts.retrievedAt ?? manifest.retrievedAt;
  }

  async get(path: string, query: Record<string, string> = {}): Promise<ApiResponse> {
    const entry = this.index[canonicalKey(path, query)];
    const status = entry ? entry.status ?? 200 : 404;
    let body: unknown = { error: "not found" };
    if (entry?.file) {
      const file = join(this.dir, entry.file);
      if (!existsSync(file)) throw new Error(`fixture file missing: ${entry.file}`);
      body = JSON.parse(readFileSync(file, "utf8"));
    } else if (status !== 200 && status !== 404) {
      body = { error: { status, message: "synthetic denial" } };
    }
    return { status, body, retrievedAt: this.retrievedAt, digest: digestOf(body), synthetic: this.synthetic };
  }
}
