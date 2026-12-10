/**
 * An in-memory Solana chain for the control-key trace (#111): accounts, recent signatures and
 * transactions, answered as JSON-RPC bodies in the shapes mainnet returns. Synthetic only.
 */
import { createHash } from "node:crypto";
import { Keypair, PublicKey } from "@solana/web3.js";
import type { IndependentSources, SourceResponse } from "../src/verify/sources.ts";
import { LOADER_UPGRADEABLE, SQUADS_MULTISIG_DISCRIMINATOR, SQUADS_V3, SQUADS_V3_MS_DISCRIMINATOR, SQUADS_V4, TOKEN_2022, TOKEN_LEGACY, METAPLEX_METADATA } from "../src/verify/keys.ts";

export interface ModelAccount {
  owner: string;
  data?: Uint8Array;
  /** jsonParsed view, for mints. */
  parsed?: unknown;
  executable?: boolean;
}

export class ChainModel {
  readonly accounts = new Map<string, ModelAccount>();
  readonly signatures = new Map<string, string[]>();
  readonly transactions = new Map<string, { accountKeys: string[]; programs: string[] }>();
  /** Calls that should fail, by "<method>:<first param>". */
  readonly failing = new Set<string>();
  /** Calls answered HTTP 429 this many more times, by "<method>:<first param>". */
  readonly limited = new Map<string, number>();
  calls = 0;

  constructor(private readonly retrievedAt = "2026-12-10T02:00:00Z", private readonly synthetic = true) {}

  private answer(result: unknown): unknown {
    return { jsonrpc: "2.0", id: 1, result };
  }

  private accountValue(address: string, encoding: string, slice?: { offset: number; length: number }) {
    const a = this.accounts.get(address);
    if (!a) return null;
    if (encoding === "jsonParsed" && a.parsed) return { owner: a.owner, executable: !!a.executable, lamports: 1_461_600, data: { parsed: a.parsed, program: a.owner === TOKEN_2022 ? "spl-token-2022" : "spl-token", space: 82 } };
    let bytes = a.data ?? new Uint8Array();
    if (slice) bytes = bytes.subarray(slice.offset, slice.offset + slice.length);
    return { owner: a.owner, executable: !!a.executable, lamports: 1_000_000, data: [Buffer.from(bytes).toString("base64"), "base64"] };
  }

  async chain(method: string, params: unknown[]): Promise<SourceResponse> {
    this.calls++;
    const first = params[0];
    const opts = (params[1] ?? {}) as { encoding?: string; dataSlice?: { offset: number; length: number }; limit?: number };
    const base = { source: "solana-rpc" as const, endpoint: method, query: { account: Array.isArray(first) ? first.join(",") : String(first), rpc: "model" }, retrievedAt: this.retrievedAt, synthetic: this.synthetic };
    const callKey = `${method}:${Array.isArray(first) ? first.join(",") : String(first)}`;
    const left = this.limited.get(callKey) ?? 0;
    if (left > 0) {
      this.limited.set(callKey, left - 1);
      return { ...base, status: 429, body: null, digest: "0".repeat(64), error: "HTTP 429" };
    }
    if (this.failing.has(callKey)) return { ...base, status: 0, body: null, digest: "0".repeat(64), error: "no answer within 6000 ms" };
    let body: unknown;
    if (method === "getAccountInfo") body = this.answer({ context: { slot: 390_000_000 }, value: this.accountValue(String(first), opts.encoding ?? "base64", opts.dataSlice) });
    else if (method === "getMultipleAccounts") body = this.answer({ context: { slot: 390_000_000 }, value: (first as string[]).map((a) => this.accountValue(a, opts.encoding ?? "base64", opts.dataSlice)) });
    else if (method === "getSignaturesForAddress") body = this.answer((this.signatures.get(String(first)) ?? []).slice(0, opts.limit ?? 1000).map((signature, i) => ({ signature, slot: 389_999_000 - i, err: null, blockTime: 1_765_300_000 - i })));
    else if (method === "getTransaction") {
      const t = this.transactions.get(String(first));
      body = this.answer(t ? {
        slot: 389_999_000,
        transaction: { signatures: [first], message: { accountKeys: t.accountKeys.map((pubkey, i) => ({ pubkey, signer: i === 0, writable: i < 3, source: "transaction" })), instructions: t.programs.map((programId) => ({ programId, accounts: [], data: "" })) } },
        meta: { err: null, innerInstructions: [], loadedAddresses: { writable: [], readonly: [] } },
      } : null);
    } else body = { jsonrpc: "2.0", id: 1, error: { code: -32601, message: "Method not found" } };
    return { ...base, status: 200, body, digest: createHash("sha256").update(JSON.stringify(body)).digest("hex") };
  }

  /** As IndependentSources: only `chain` answers; everything else is unreachable. */
  sources(): IndependentSources {
    const off = (endpoint: string) => async (): Promise<SourceResponse> => ({ source: "solana-rpc", endpoint, query: {}, status: 0, body: null, retrievedAt: this.retrievedAt, digest: "0".repeat(64), synthetic: true, error: "not recorded" });
    return {
      jupiterPrice: off("/price/v3"), jupiterToken: off("/tokens/v2/search"), dexPairs: off("dex"), tokenSupply: off("getTokenSupply"),
      largestAccounts: off("getTokenLargestAccounts"), pythFeeds: off("pyth"), pythLatest: off("pyth"),
      chain: (m, p) => this.chain(m, p),
    };
  }

  // ---------- builders ----------

  /** A deterministic on-curve wallet address. */
  static wallet(seed: string): string {
    return Keypair.fromSeed(createHash("sha256").update(`wallet:${seed}`).digest()).publicKey.toBase58();
  }

  /** A deterministic off-curve address (a PDA of an arbitrary program). */
  static pda(seed: string, program = "Stake11111111111111111111111111111111111111"): string {
    return PublicKey.findProgramAddressSync([Buffer.from(seed)], new PublicKey(program))[0].toBase58();
  }

  mint(address: string, program: typeof TOKEN_LEGACY | typeof TOKEN_2022, info: Record<string, unknown>) {
    this.accounts.set(address, { owner: program, parsed: { type: "mint", info: { decimals: 6, isInitialized: true, supply: "1000000000000000", mintAuthority: null, freezeAuthority: null, ...info } } });
  }

  /** An upgradeable program with its program data account; authority null = upgrade authority removed. */
  upgradeable(program: string, authority: string | null) {
    const programData = PublicKey.findProgramAddressSync([new PublicKey(program).toBuffer()], new PublicKey(LOADER_UPGRADEABLE))[0];
    const p = new Uint8Array(36);
    p.set([2, 0, 0, 0]);
    p.set(programData.toBytes(), 4);
    this.accounts.set(program, { owner: LOADER_UPGRADEABLE, data: p, executable: true });
    const d = new Uint8Array(45 + 64);
    d.set([3, 0, 0, 0]);
    if (authority) {
      d[12] = 1;
      d.set(new PublicKey(authority).toBytes(), 13);
    }
    this.accounts.set(programData.toBase58(), { owner: LOADER_UPGRADEABLE, data: d });
  }

  immutableProgram(program: string, loader = "BPFLoader2111111111111111111111111111111111") {
    this.accounts.set(program, { owner: loader, data: new Uint8Array(8), executable: true });
  }

  /** A Squads v4 multisig account; members' permissions default to all (7). */
  squads(address: string, o: { threshold: number; members: Array<{ key: string; permissions?: number }>; configAuthority?: string; timeLock?: number }) {
    const n = o.members.length;
    const b = new Uint8Array(8 + 32 + 32 + 2 + 4 + 8 + 8 + 1 + 1 + 4 + n * 33);
    let at = 0;
    b.set(SQUADS_MULTISIG_DISCRIMINATOR, at); at += 8;
    b.set(new PublicKey(ChainModel.wallet(`create:${address}`)).toBytes(), at); at += 32;
    b.set(new PublicKey(o.configAuthority ?? "11111111111111111111111111111111").toBytes(), at); at += 32;
    b[at] = o.threshold & 0xff; b[at + 1] = o.threshold >> 8; at += 2;
    new DataView(b.buffer).setUint32(at, o.timeLock ?? 0, true); at += 4;
    at += 16; // transaction indexes
    b[at] = 0; at += 1; // rent collector: None
    b[at] = 255; at += 1; // bump
    new DataView(b.buffer).setUint32(at, n, true); at += 4;
    for (const m of o.members) {
      b.set(new PublicKey(m.key).toBytes(), at);
      b[at + 32] = m.permissions ?? 7;
      at += 33;
    }
    this.accounts.set(address, { owner: SQUADS_V4, data: b });
  }

  /** A Squads v3 Ms account. */
  squadsV3(address: string, threshold: number, keys: string[]) {
    const b = new Uint8Array(58 + keys.length * 32);
    b.set(SQUADS_V3_MS_DISCRIMINATOR, 0);
    b[8] = threshold & 0xff; b[9] = threshold >> 8;
    b[10] = 1; // authority_index
    b.set(new PublicKey(ChainModel.wallet(`v3create:${address}`)).toBytes(), 21);
    new DataView(b.buffer).setUint32(54, keys.length, true);
    keys.forEach((k, i) => b.set(new PublicKey(k).toBytes(), 58 + 32 * i));
    this.accounts.set(address, { owner: SQUADS_V3, data: b });
  }

  /** One transaction in which `actor` (a vault) took part, run by `programs`. */
  activity(actor: string, signature: string, accountKeys: string[], programs: string[]) {
    this.signatures.set(actor, [...(this.signatures.get(actor) ?? []), signature]);
    this.transactions.set(signature, { accountKeys, programs });
  }

  /** Metaplex metadata for `mint` held at its PDA. */
  metaplex(metadataPda: string, mint: string, updateAuthority: string, mutable = true) {
    const str = (s: string) => { const b = Buffer.alloc(4 + s.length); b.writeUInt32LE(s.length, 0); b.write(s, 4); return b; };
    const head = Buffer.alloc(65);
    head[0] = 4;
    Buffer.from(new PublicKey(updateAuthority).toBytes()).copy(head, 1);
    Buffer.from(new PublicKey(mint).toBytes()).copy(head, 33);
    const tail = Buffer.from([0, 0, /* creators: None */ 0, /* primary sale */ 0, mutable ? 1 : 0]);
    this.accounts.set(metadataPda, { owner: METAPLEX_METADATA, data: Uint8Array.from(Buffer.concat([head, str("ACME"), str("ACME"), str("https://example.invalid/acme.json"), tail])) });
  }

  /** An SPL Token multisig account (355 bytes). */
  splMultisig(address: string, m: number, signers: string[], program = TOKEN_LEGACY) {
    const b = new Uint8Array(355);
    b[0] = m; b[1] = signers.length; b[2] = 1;
    signers.forEach((s, i) => b.set(new PublicKey(s).toBytes(), 3 + 32 * i));
    this.accounts.set(address, { owner: program, data: b });
  }
}
