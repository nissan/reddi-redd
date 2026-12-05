/**
 * Read a Solana mint account and report its Token-2022 issuer controls (issue #27).
 * Tokenized stocks such as xStocks set a permanent delegate, a pause switch and a
 * scaled UI amount multiplier on purpose. A naive safety check reads them as rug
 * signals; the equity brief explains them instead.
 */
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const TOKEN_LEGACY = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

export interface MintAccount {
  mint: string;
  /** JSON-RPC getAccountInfo result with jsonParsed encoding, or null when the account is absent. */
  body: unknown;
  retrievedAt: string;
  digest: string;
  synthetic: boolean;
  rpc: string;
}

export interface MintReader {
  read(mint: string): Promise<MintAccount>;
}

const digestOf = (body: unknown) => createHash("sha256").update(JSON.stringify(body ?? null)).digest("hex");

/** Reads mainnet mint accounts over JSON-RPC. The RPC URL is recorded without its query string. */
export class RpcMintReader implements MintReader {
  constructor(private readonly url: string, private readonly fetchImpl: typeof fetch = fetch) {}
  async read(mint: string): Promise<MintAccount> {
    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed" }] }),
    });
    const body = (await res.json()) as unknown;
    return { mint, body, retrievedAt: new Date().toISOString(), digest: digestOf(body), synthetic: false, rpc: redactUrl(this.url) };
  }
}

/** Replays recorded getAccountInfo responses from fixtures/rwa/mint-<mint>.json. */
export class FixtureMintReader implements MintReader {
  constructor(private readonly dir: string, private readonly synthetic: boolean, private readonly retrievedAt: string) {}
  async read(mint: string): Promise<MintAccount> {
    const file = join(this.dir, `mint-${mint}.json`);
    const body = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as unknown) : { result: { value: null } };
    return { mint, body, retrievedAt: this.retrievedAt, digest: digestOf(body), synthetic: this.synthetic, rpc: "fixture" };
  }
}

export function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname === "/" ? "" : "/…"}`;
  } catch {
    return "rpc";
  }
}

export interface IssuerControls {
  program: "token-2022" | "token" | "unknown";
  /** Present when the account was found and parsed. */
  parsed: boolean;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  permanentDelegate?: string | null;
  pausable?: { authority: string | null; paused: boolean };
  scaledUi?: { authority: string | null; multiplier: number; newMultiplier?: number; effectiveAt?: string };
  transferHook?: { authority: string | null; programId: string | null };
  defaultAccountState?: string;
  /** Name and symbol from the Token-2022 tokenMetadata extension, when present. */
  metadata?: { name: string | null; symbol: string | null; uri: string | null };
  /** Extension names present but not interpreted here. */
  other: string[];
}

type Ext = { extension?: string; state?: Record<string, unknown> };

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

/** Parse the jsonParsed mint into the controls the brief explains. */
export function issuerControls(acct: MintAccount, now: Date = new Date(acct.retrievedAt || Date.now())): IssuerControls {
  const value = (acct.body as { result?: { value?: unknown } })?.result?.value as
    | { owner?: string; data?: { parsed?: { info?: Record<string, unknown> } } }
    | null
    | undefined;
  const info = value?.data?.parsed?.info;
  if (!value || !info) return { program: "unknown", parsed: false, mintAuthority: null, freezeAuthority: null, other: [] };
  const program = value.owner === TOKEN_2022 ? "token-2022" : value.owner === TOKEN_LEGACY ? "token" : "unknown";
  const out: IssuerControls = {
    program,
    parsed: true,
    mintAuthority: str(info.mintAuthority),
    freezeAuthority: str(info.freezeAuthority),
    other: [],
  };
  for (const e of (Array.isArray(info.extensions) ? info.extensions : []) as Ext[]) {
    const s = e.state ?? {};
    switch (e.extension) {
      case "permanentDelegate":
        out.permanentDelegate = str(s.delegate);
        break;
      case "pausableConfig":
        out.pausable = { authority: str(s.authority), paused: s.paused === true };
        break;
      case "scaledUiAmountConfig": {
        // The new multiplier replaces the old one once its effective time has passed.
        let m = Number(s.multiplier);
        const nm = Number(s.newMultiplier);
        const ts = Number(s.newMultiplierEffectiveTimestamp);
        const due = Number.isFinite(ts) && ts > 0 && ts * 1000 <= now.getTime();
        if (due && Number.isFinite(nm) && nm > 0) m = nm;
        out.scaledUi = {
          authority: str(s.authority),
          multiplier: Number.isFinite(m) && m > 0 ? m : 1,
          ...(!due && Number.isFinite(nm) && nm > 0 && nm !== m ? { newMultiplier: nm } : {}),
          ...(!due && Number.isFinite(ts) && ts > 0 ? { effectiveAt: new Date(ts * 1000).toISOString() } : {}),
        };
        break;
      }
      case "transferHook":
        out.transferHook = { authority: str(s.authority), programId: str(s.programId) };
        break;
      case "tokenMetadata":
        out.metadata = { name: str(s.name), symbol: str(s.symbol), uri: str(s.uri) };
        break;
      case "defaultAccountState":
        out.defaultAccountState = str(s.accountState) ?? undefined;
        break;
      default:
        if (e.extension) out.other.push(e.extension);
    }
  }
  return out;
}
