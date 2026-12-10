/**
 * Control keys and post-quantum exposure of a Solana token (issue #111, REDD-046).
 *
 * On Solana an address is its Ed25519 public key, so every wallet that holds a power over a
 * token has already published its public key on-chain. If Ed25519 were broken (by a quantum
 * computer or a classical advance; NSA flagged EdDSA in its 2 to 3 Dec 2026 guidance, and the
 * Solana Foundation targets opt-in post-quantum backup keys by 31 Mar 2027), whoever can forge
 * those signatures can exercise those powers. This module traces every key that can:
 *
 * - directly: mint and freeze authority, Metaplex metadata update authority, and every Token-2022
 *   extension authority the RPC reports (permanent delegate, pause, scaled UI, hooks, fees, ...);
 * - indirectly: the members and config authority of a Squads v4 multisig or SPL Token multisig
 *   behind an authority, and the upgrade authority of every program involved (the token program,
 *   a transfer-hook program, the multisig program, a program that owns a PDA authority).
 *
 * It reports, per control, the holder and the fewest Ed25519 signatures that would exercise it,
 * plus two indicators. Every read is an observation with its RPC source. This is an exposure
 * indicator: it says which keys stand behind a token, not that they will be broken. A failed or
 * ambiguous read gives "not determined", never "none".
 */
import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import type { ConfirmedAsset, EvidencePack, Observation, ObservationValue, Source } from "../evidence/types.ts";
import type { IndependentSources, SourceResponse } from "./sources.ts";
import type { CgResponse, CoinGeckoClient } from "../evidence/coingecko.ts";
import { NETWORK_PLAN, PQ_REGISTER_DATE, PQ_SCHEMES_WITHOUT_PROGRAM, PQ_VERIFIERS, TEAM_PLANS, digestText, verifierFor, type TeamPlan } from "./pq.ts";

export const TOKEN_LEGACY = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const SQUADS_V4 = "SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf";
/** Squads v3 (squads-mpl): still holds older upgrade authorities, e.g. Token-2022's (verified live 10 Dec 2026). */
export const SQUADS_V3 = "SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu";
export const METAPLEX_METADATA = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
export const LOADER_UPGRADEABLE = "BPFLoaderUpgradeab1e11111111111111111111111";
const IMMUTABLE_LOADERS = new Set(["BPFLoader2111111111111111111111111111111111", "BPFLoader1111111111111111111111111111111111"]);
const NATIVE_LOADER = "NativeLoader1111111111111111111111111111111";
const SYSTEM = "11111111111111111111111111111111";
/** Programs that appear in almost every transaction and never own an authority PDA. */
const PLUMBING = new Set([SYSTEM, "ComputeBudget111111111111111111111111111111", "BPFLoaderUpgradeab1e11111111111111111111111", TOKEN_LEGACY, TOKEN_2022,
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo"]);

const PROGRAM_NAME: Record<string, string> = {
  [TOKEN_LEGACY]: "SPL Token program",
  [TOKEN_2022]: "Token-2022 program",
  [SQUADS_V4]: "Squads v4 multisig program",
  [SQUADS_V3]: "Squads v3 multisig program",
  [METAPLEX_METADATA]: "Metaplex Token Metadata program",
};

/** The Solana Foundation timeline the notes cite. */
export const PQ_CONTEXT =
  "Exposure indicator, not a prediction: no practical Ed25519 break has been shown. Solana's opt-in post-quantum backup keys are targeted for 31 Mar 2027 (Solana Foundation, 3 Dec 2026) and cannot be read on-chain yet.";

/** Fewest Ed25519 signatures that exercise a control: a count, "none" (no key can), or null (not determined). */
export type Forge = number | "none" | null;

export type HolderKind = "wallet" | "pq-signer" | "squads" | "spl-multisig" | "program" | "none" | "immutable" | "builtin" | "unknown";

export interface KeyHolder {
  address: string | null;
  kind: HolderKind;
  forge: Forge;
  /** One plain sentence on what this holder is and why it counts as it does. */
  detail: string;
  /** Observation IDs that support this holder (account reads, threshold). */
  evidence: string[];
  /** The program that controls a PDA or owns a multisig account. */
  program?: string;
  /** For a pq-signer: the post-quantum scheme its verifier program checks. */
  scheme?: string;
  threshold?: number;
  timeLockSeconds?: number;
  vaultIndex?: number;
  multisig?: string;
  members?: KeyHolder[];
  configAuthority?: KeyHolder;
}

export interface Control {
  role: string;
  label: string;
  /** token: this token's own powers; program: a program every token or account on it depends on. */
  scope: "token" | "program";
  holder: KeyHolder;
  observationId: string;
}

export interface KeyExposure {
  controls: Control[];
  /** Distinct Ed25519 wallets that can take part in a token-scope control. */
  exposedKeys: string[];
  /** Distinct Ed25519 wallets behind program-scope controls. */
  exposedProgramKeys: string[];
  minForged: Forge;
  minForgedPrograms: Forge;
  /** True when some control was not determined, so a minimum is an upper bound. */
  partial: boolean;
  /** Holders that sign through a known post-quantum verifier program. */
  pqSigners: number;
  /** Known post-quantum verifier programs found deployed on mainnet in this run. */
  verifiersLive: string[];
  /** The issuer's published post-quantum plan, from the dated register; null when none was found. */
  teamPlan: (TeamPlan & { registerDate: string }) | null;
  network: typeof NETWORK_PLAN;
  /** Post-quantum mentions in CoinGecko News and Insights for this coin and for Solana, and the team's official channels. */
  coingecko?: CoinGeckoSignals;
  observations: Observation[];
  note: string;
}

// ---------- small helpers ----------

const isOk = (r: SourceResponse) => r.status === 200 && r.body !== null && !(r.body as { error?: unknown }).error;
const result = (r: SourceResponse) => (r.body as { result?: unknown } | null)?.result;

function bytesOf(value: unknown): Uint8Array | null {
  const data = (value as { data?: unknown } | null)?.data;
  if (Array.isArray(data) && typeof data[0] === "string" && data[1] === "base64") return Uint8Array.from(Buffer.from(data[0], "base64"));
  return null;
}

const key58 = (b: Uint8Array, at: number) => new PublicKey(b.subarray(at, at + 32)).toBase58();
const u16 = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8);
const u32 = (b: Uint8Array, at: number) => (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16)) + b[at + 3]! * 2 ** 24;

export function onCurve(address: string): boolean | null {
  try {
    return PublicKey.isOnCurve(new PublicKey(address).toBytes());
  } catch {
    return null;
  }
}

/** Anchor account discriminator: first 8 bytes of sha256("account:<Name>"). */
export const SQUADS_MULTISIG_DISCRIMINATOR = createHash("sha256").update("account:Multisig").digest().subarray(0, 8);
export const SQUADS_V3_MS_DISCRIMINATOR = createHash("sha256").update("account:Ms").digest().subarray(0, 8);

/** Squads v3 authority PDA: ["squad", multisig, u32 LE index, "authority"] (squads-mpl lib.rs create_transaction). */
export function squadsV3Authority(multisig: string, index: number): string {
  const i = Buffer.alloc(4);
  i.writeUInt32LE(index);
  return PublicKey.findProgramAddressSync([Buffer.from("squad"), new PublicKey(multisig).toBuffer(), i, Buffer.from("authority")], new PublicKey(SQUADS_V3))[0].toBase58();
}

/** Squads v3 Ms account (squads-mpl state.rs): threshold, authority_index, indexes, bump, create_key, external flag, keys. */
export function parseSquadsV3(b: Uint8Array): SquadsMultisig | null {
  try {
    if (b.length < 58 || !Buffer.from(b.subarray(0, 8)).equals(SQUADS_V3_MS_DISCRIMINATOR)) return null;
    const threshold = u16(b, 8);
    const n = u32(b, 54);
    if (n > 512 || 58 + n * 32 > b.length) return null;
    // v3 members all vote; no config authority or time lock.
    return { configAuthority: null, threshold, timeLock: 0, members: Array.from({ length: n }, (_, k) => ({ key: key58(b, 58 + 32 * k), permissions: 7 })) };
  } catch {
    return null;
  }
}

export function squadsVault(multisig: string, index: number): string {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("multisig"), new PublicKey(multisig).toBuffer(), Buffer.from("vault"), Buffer.from([index])],
    new PublicKey(SQUADS_V4),
  )[0].toBase58();
}

export function metadataAddress(mint: string): string {
  const program = new PublicKey(METAPLEX_METADATA);
  return PublicKey.findProgramAddressSync([Buffer.from("metadata"), program.toBuffer(), new PublicKey(mint).toBuffer()], program)[0].toBase58();
}

export interface SquadsMultisig {
  configAuthority: string | null;
  threshold: number;
  timeLock: number;
  members: Array<{ key: string; permissions: number }>;
}

/** Parse a Squads v4 Multisig account (Anchor layout, programs/squads_multisig_program/src/state/multisig.rs). */
export function parseSquadsMultisig(b: Uint8Array): SquadsMultisig | null {
  try {
    if (b.length < 99 || !Buffer.from(b.subarray(0, 8)).equals(SQUADS_MULTISIG_DISCRIMINATOR)) return null;
    let at = 8 + 32; // discriminator, create_key
    const config = key58(b, at);
    at += 32;
    const threshold = u16(b, at);
    at += 2;
    const timeLock = u32(b, at);
    at += 4 + 8 + 8; // time_lock, transaction_index, stale_transaction_index
    at += b[at] === 1 ? 33 : 1; // rent_collector: Option<Pubkey>
    at += 1; // bump
    const n = u32(b, at);
    at += 4;
    if (n > 512 || at + n * 33 > b.length) return null;
    const members = [];
    for (let i = 0; i < n; i++, at += 33) members.push({ key: key58(b, at), permissions: b[at + 32]! });
    return { configAuthority: config === SYSTEM ? null : config, threshold, timeLock, members };
  } catch {
    return null;
  }
}

/** SPL Token multisig account: m, n, initialized, then up to 11 signer keys (355 bytes). */
export function parseSplMultisig(b: Uint8Array): { m: number; signers: string[] } | null {
  if (b.length !== 355 || b[2] !== 1) return null;
  const m = b[0]!;
  const n = b[1]!;
  if (n < 1 || n > 11 || m < 1 || m > n) return null;
  return { m, signers: Array.from({ length: n }, (_, i) => key58(b, 3 + 32 * i)) };
}

/** Metaplex metadata: key, update authority, mint, name, symbol, uri, fee, creators, primary sale, is_mutable. */
export function parseMetaplexMetadata(b: Uint8Array): { updateAuthority: string; mutable: boolean | null } | null {
  if (b.length < 65 || b[0] !== 4) return null; // Key::MetadataV1
  const updateAuthority = key58(b, 1);
  try {
    let at = 65;
    for (let i = 0; i < 3; i++) at += 4 + u32(b, at); // name, symbol, uri
    at += 2; // seller_fee_basis_points
    if (b[at] === 1) at += 1 + 4 + u32(b, at + 1) * 34;
    else at += 1;
    at += 1; // primary_sale_happened
    if (at >= b.length) return { updateAuthority, mutable: null };
    return { updateAuthority, mutable: b[at] === 1 };
  } catch {
    return { updateAuthority, mutable: null };
  }
}

/** Sum of the `need` smallest costs; null when any is undetermined, "none" when too few can sign. */
export function thresholdCost(costs: Forge[], need: number): Forge {
  if (need <= 0) return 0;
  if (costs.some((c) => c === null)) return null;
  const finite = (costs.filter((c) => typeof c === "number") as number[]).sort((a, b) => a - b);
  if (finite.length < need) return "none";
  return finite.slice(0, need).reduce((s, c) => s + c, 0);
}

/** The cheaper of several independent paths. */
export function cheapest(costs: Forge[]): { forge: Forge; partial: boolean } {
  const finite = costs.filter((c) => typeof c === "number") as number[];
  const unknown = costs.some((c) => c === null);
  if (finite.length) return { forge: Math.min(...finite), partial: unknown };
  return { forge: unknown ? null : "none", partial: unknown };
}

const EXTENSION_LABEL: Record<string, string> = {
  "permanentDelegate.delegate": "Permanent delegate (can move or burn any holder's tokens)",
  "pausableConfig.authority": "Pause authority (can stop all transfers)",
  "scaledUiAmountConfig.authority": "Scaled UI amount authority (can change displayed balances)",
  "transferHook.authority": "Transfer hook authority (can change the program run on every transfer)",
  "tokenMetadata.updateAuthority": "Token metadata update authority",
  "metadataPointer.authority": "Metadata pointer authority",
  "transferFeeConfig.transferFeeConfigAuthority": "Transfer fee authority",
  "transferFeeConfig.withdrawWithheldAuthority": "Withheld fee withdrawal authority",
  "interestBearingConfig.rateAuthority": "Interest rate authority",
  "mintCloseAuthority.closeAuthority": "Mint close authority",
  "confidentialTransferMint.authority": "Confidential transfer authority",
  "groupPointer.authority": "Group pointer authority",
  "groupMemberPointer.authority": "Group member pointer authority",
  "tokenGroup.updateAuthority": "Token group update authority",
};

// ---------- the trace ----------

interface Pending {
  metric: string;
  unit: string;
  value: ObservationValue;
  coverage: Observation["coverage"];
  read: SourceResponse | null;
  pointer: string;
  note: string;
  derivation?: Observation["derivation"];
}

const MAX_DEPTH = 2;
const MAX_PROGRAMS = 6;
const SCAN_SIGNATURES = 5;
const SCAN_TRANSACTIONS = 5;
const SQUADS_VAULTS_TRIED = 8;
/** The whole trace gives up after this; later reads answer "not determined". Runs beside the cross-check. */
export const TRACE_BUDGET_MS = 20_000;
/** Waits before retrying a read the RPC rate-limited (HTTP 429); the public RPC does this to bursts of getTransaction. */
export const RATE_LIMIT_BACKOFF_MS = [500, 1_000, 2_000, 4_000] as const;

class Tracer {
  private readonly reads = new Map<string, Promise<SourceResponse>>();
  private readonly holders = new Map<string, Promise<KeyHolder>>();
  readonly pending: Pending[] = [];
  /** Programs whose upgrade authority belongs in the trace, with why. */
  readonly programs = new Map<string, string>();

  private readonly deadline: number;
  constructor(private readonly src: Required<Pick<IndependentSources, "chain">>, private readonly budgetMs = TRACE_BUDGET_MS, private readonly backoffMs = RATE_LIMIT_BACKOFF_MS) {
    this.deadline = Date.now() + budgetMs;
  }

  /** One read, retried with backoff while the RPC answers 429 and the budget lasts. */
  private async fetch(method: string, params: unknown[]): Promise<SourceResponse> {
    const failed = (e: unknown): SourceResponse => ({
      source: "solana-rpc", endpoint: method, query: {}, status: 0, body: null, retrievedAt: new Date().toISOString(),
      digest: "0".repeat(64), synthetic: false, error: e instanceof Error ? e.message : "request failed",
    });
    let r = await this.src.chain(method, params).catch(failed);
    for (const wait of this.backoffMs) {
      if (r.status !== 429 || Date.now() + wait > this.deadline) break;
      await new Promise((resolve) => setTimeout(resolve, wait));
      r = await this.src.chain(method, params).catch(failed);
    }
    return r;
  }

  /** Provisional IDs (K1, K2, ...); placeKeyExposure renumbers them into the Safety pack. */
  id(i: number) {
    return `K${i + 1}`;
  }

  record(p: Pending): string {
    this.pending.push(p);
    return this.id(this.pending.length - 1);
  }

  call(method: string, params: unknown[]): Promise<SourceResponse> {
    const k = `${method}:${JSON.stringify(params)}`;
    let hit = this.reads.get(k);
    if (!hit && Date.now() > this.deadline) {
      return Promise.resolve({ source: "solana-rpc", endpoint: method, query: {}, status: 0, body: null, retrievedAt: new Date().toISOString(), digest: "0".repeat(64), synthetic: false, error: `trace time budget (${this.budgetMs / 1000} s) spent` });
    }
    if (!hit) {
      hit = this.fetch(method, params);
      this.reads.set(k, hit);
    }
    return hit;
  }

  account(address: string, slice?: { offset: number; length: number }) {
    return this.call("getAccountInfo", [address, { encoding: "base64", commitment: "confirmed", ...(slice ? { dataSlice: slice } : {}) }]);
  }

  addProgram(id: string, why: string) {
    if (!this.programs.has(id) && this.programs.size < MAX_PROGRAMS) this.programs.set(id, why);
  }

  holder(address: string, depth: number): Promise<KeyHolder> {
    let hit = this.holders.get(address);
    if (!hit) {
      hit = this.classify(address, depth);
      this.holders.set(address, hit);
    }
    return hit;
  }

  private async classify(address: string, depth: number): Promise<KeyHolder> {
    const curve = onCurve(address);
    if (curve === null) return { address, kind: "unknown", forge: null, detail: "Not a valid Solana address.", evidence: [] };
    const read = await this.account(address);
    if (!isOk(read)) {
      // An on-curve address has a private key whatever its account holds; only the multisig check is lost.
      if (curve) return { address, kind: "wallet", forge: 1, detail: "Ed25519 key: the address is its public key, already visible on-chain. (Account read failed, so a token-multisig layout was not checked.)", evidence: [] };
      return { address, kind: "unknown", forge: null, detail: `Account could not be read (${read.error ?? "RPC error"}); not determined.`, evidence: [] };
    }
    const value = (result(read) as { value?: { owner?: string } | null } | undefined)?.value ?? null;
    const owner = value?.owner;
    const data = value ? bytesOf(value) : null;
    const accountObs = () => this.record({ metric: "control_account", unit: "account", value: owner ?? "empty", coverage: "present", read, pointer: "/result/value/owner",
      note: `Owner program of ${address}.` });

    if (data && (owner === TOKEN_LEGACY || owner === TOKEN_2022)) {
      const ms = parseSplMultisig(data);
      if (ms) {
        const evidence = [accountObs()];
        const members = depth >= MAX_DEPTH ? [] : await Promise.all(ms.signers.map((s) => this.holder(s, depth + 1)));
        const forge = depth >= MAX_DEPTH ? null : thresholdCost(members.map((m) => m.forge), ms.m);
        evidence.push(this.record({ metric: "multisig_threshold", unit: "signatures", value: ms.m, coverage: "present", read, pointer: "/result/value/data (byte 0: m)",
          note: `SPL Token multisig ${address}: ${ms.m} of ${ms.signers.length} signers.` }));
        return { address, kind: "spl-multisig", forge, threshold: ms.m, members, program: owner, evidence,
          detail: `SPL Token multisig: ${ms.m} of ${ms.signers.length} signers must sign.` };
      }
    }
    const ownerPq = verifierFor(owner);
    if (ownerPq && owner) return this.pqSigner(address, owner, ownerPq.scheme, read, "/result/value/owner", `Account owned by ${ownerPq.label}.`);
    if (data && owner === SQUADS_V4) {
      const ms = parseSquadsMultisig(data);
      if (ms) return this.squads(address, address, null, ms, read, depth);
    }
    if (curve) {
      return { address, kind: "wallet", forge: 1, evidence: [], detail: "Ed25519 key: the address is its public key, already visible on-chain." };
    }
    return this.pda(address, depth, read);
  }

  private async squads(holderAddress: string, multisig: string, vaultIndex: number | null, ms: SquadsMultisig, read: SourceResponse, depth: number, program: string = SQUADS_V4): Promise<KeyHolder> {
    const v = program === SQUADS_V3 ? "v3" : "v4";
    this.addProgram(program, "runs the Squads multisig behind a control");
    const voters = ms.members.filter((m) => (m.permissions & 2) === 2);
    const evidence = [this.record({ metric: "multisig_threshold", unit: "signatures", value: ms.threshold, coverage: "present", read, pointer: "/result/value/data (Multisig.threshold)",
      note: `Squads ${v} multisig ${multisig}: ${ms.threshold} of ${voters.length} voting members${ms.timeLock ? `, ${duration(ms.timeLock)} time lock` : ", no time lock"}.` })];
    const deep = depth < MAX_DEPTH;
    const members = deep ? await Promise.all(voters.map((m) => this.holder(m.key, depth + 1))) : [];
    const config = ms.configAuthority && deep ? await this.holder(ms.configAuthority, depth + 1) : undefined;
    const votePath = deep ? thresholdCost(members.map((m) => m.forge), ms.threshold) : null;
    const paths: Forge[] = [votePath];
    if (ms.configAuthority) paths.push(config ? config.forge : null);
    const { forge } = cheapest(paths);
    const where = vaultIndex === null ? `Squads ${v} multisig account` : `Squads ${v} ${v === "v3" ? "authority" : "vault"} ${vaultIndex} of multisig ${multisig}`;
    return {
      address: holderAddress, kind: "squads", forge, program, multisig, threshold: ms.threshold, timeLockSeconds: ms.timeLock, members, evidence,
      ...(vaultIndex !== null ? { vaultIndex } : {}),
      ...(config ? { configAuthority: config } : {}),
      detail: `${where}: ${ms.threshold} of ${voters.length} voting members must approve${ms.timeLock ? ` after a ${duration(ms.timeLock)} time lock` : ""}.${ms.configAuthority ? " A config authority is set and can change members and threshold alone." : ""}`,
    };
  }

  /** Off-curve address: no private key. Find the program that signs for it from its recent transactions. */
  private async pda(address: string, depth: number, accountRead: SourceResponse): Promise<KeyHolder> {
    const base: KeyHolder = { address, kind: "program", forge: null, evidence: [],
      detail: "Program-derived address: no private key; a program signs for it. The controlling program was not identified, so exposure is not determined." };
    const sigs = await this.call("getSignaturesForAddress", [address, { limit: SCAN_SIGNATURES, commitment: "confirmed" }]);
    const list = isOk(sigs) ? ((result(sigs) as Array<{ signature?: string; err?: unknown }> | undefined) ?? []) : [];
    const programs = new Set<string>();
    const keys = new Set<string>();
    for (const s of list.filter((x) => typeof x.signature === "string").slice(0, SCAN_TRANSACTIONS)) {
      const tx = await this.call("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
      if (!isOk(tx)) continue;
      const t = result(tx) as { transaction?: { message?: { accountKeys?: Array<{ pubkey?: string } | string>; instructions?: Array<{ programId?: string }> } }; meta?: { innerInstructions?: Array<{ instructions?: Array<{ programId?: string }> }>; loadedAddresses?: { writable?: string[]; readonly?: string[] } } } | null;
      const msg = t?.transaction?.message;
      for (const k of msg?.accountKeys ?? []) keys.add(typeof k === "string" ? k : k.pubkey ?? "");
      for (const k of [...(t?.meta?.loadedAddresses?.writable ?? []), ...(t?.meta?.loadedAddresses?.readonly ?? [])]) keys.add(k);
      for (const ix of msg?.instructions ?? []) if (ix.programId) programs.add(ix.programId);
      for (const inner of t?.meta?.innerInstructions ?? []) for (const ix of inner.instructions ?? []) if (ix.programId) programs.add(ix.programId);
    }
    keys.delete("");
    keys.delete(address);
    if (programs.has(SQUADS_V3)) {
      const candidates = [...keys].filter((k) => !programs.has(k) && onCurve(k) === false).slice(0, 100);
      if (candidates.length) {
        const heads = await this.call("getMultipleAccounts", [candidates, { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 8 } }]);
        const values = isOk(heads) ? ((result(heads) as { value?: Array<{ owner?: string } | null> } | undefined)?.value ?? []) : [];
        for (const [i, v] of values.entries()) {
          const head = v ? bytesOf(v) : null;
          if (v?.owner !== SQUADS_V3 || !head || !Buffer.from(head).equals(SQUADS_V3_MS_DISCRIMINATOR)) continue;
          const multisig = candidates[i]!;
          const index = Array.from({ length: SQUADS_VAULTS_TRIED }, (_, n) => n + 1).find((n) => squadsV3Authority(multisig, n) === address);
          if (index === undefined) continue;
          const full = await this.account(multisig);
          const ms = isOk(full) ? parseSquadsV3(bytesOf((result(full) as { value?: unknown })?.value) ?? new Uint8Array()) : null;
          if (!ms) continue;
          const h = await this.squads(address, multisig, index, ms, full, depth, SQUADS_V3);
          h.evidence.unshift(this.record({ metric: "control_vault_match", unit: "account", value: multisig, coverage: "present", read: sigs, pointer: "/result (recent signatures, then derivation)",
            note: `${address} equals the Squads v3 authority PDA ["squad", ${multisig}, ${index}, "authority"]; the multisig was found in the address's recent transactions.` }));
          return h;
        }
      }
    }
    if (programs.has(SQUADS_V4)) {
      const candidates = [...keys].filter((k) => !programs.has(k) && onCurve(k) === false).slice(0, 100);
      if (candidates.length) {
        const heads = await this.call("getMultipleAccounts", [candidates, { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 8 } }]);
        const values = isOk(heads) ? ((result(heads) as { value?: Array<{ owner?: string } | null> } | undefined)?.value ?? []) : [];
        for (const [i, v] of values.entries()) {
          const head = v ? bytesOf(v) : null;
          if (v?.owner !== SQUADS_V4 || !head || !Buffer.from(head).equals(SQUADS_MULTISIG_DISCRIMINATOR)) continue;
          const multisig = candidates[i]!;
          const index = Array.from({ length: SQUADS_VAULTS_TRIED }, (_, n) => n).find((n) => squadsVault(multisig, n) === address);
          if (index === undefined) continue;
          const full = await this.account(multisig);
          const ms = isOk(full) ? parseSquadsMultisig(bytesOf((result(full) as { value?: unknown })?.value) ?? new Uint8Array()) : null;
          if (!ms) continue;
          const h = await this.squads(address, multisig, index, ms, full, depth);
          h.evidence.unshift(this.record({ metric: "control_vault_match", unit: "account", value: multisig, coverage: "present", read: sigs, pointer: "/result (recent signatures, then derivation)",
            note: `${address} equals the Squads v4 vault PDA ["multisig", ${multisig}, "vault", ${index}]; the multisig was found in the address's recent transactions.` }));
          return h;
        }
      }
    }
    const pq = [...programs].map((p) => verifierFor(p)).find(Boolean);
    if (pq) return this.pqSigner(address, pq.programId, pq.scheme, sigs, "/result (recent transactions' programs)", `${pq.label} ran in ${address}'s recent transactions.`);
    const owners = [...programs].filter((p) => !PLUMBING.has(p) && p !== SQUADS_V4 && p !== SQUADS_V3);
    if (owners.length === 1) {
      const program = owners[0]!;
      this.addProgram(program, `signs for the program-derived address ${address}`);
      const ev = this.record({ metric: "control_program", unit: "program", value: program, coverage: "present", read: sigs, pointer: "/result (recent transactions' programs)",
        note: `Only non-system program in ${address}'s recent transactions; most likely the program that signs for it.` });
      return { ...base, program, evidence: [ev], detail: `Program-derived address: no private key. Its recent transactions run ${PROGRAM_NAME[program] ?? program}, so exposure moves to that program's upgrade authority and whoever it lets act; not determined here.` };
    }
    if (!list.length) {
      const empty = (result(accountRead) as { value?: unknown } | undefined)?.value == null;
      return { ...base, detail: `Program-derived address: no private key${empty ? ", no account" : ""} and no recent transactions, so no program has exercised this control recently. Controller not identified; not determined.` };
    }
    return base;
  }

  /** A holder that acts only after a post-quantum signature check. Not reachable by forging Ed25519; the verifier's own upgrade authority is traced as a program control. */
  private pqSigner(address: string, program: string, scheme: string, read: SourceResponse, pointer: string, why: string): KeyHolder {
    this.addProgram(program, `verifies the ${scheme} signatures behind a control`);
    const ev = this.record({ metric: "control_pq_signer", unit: "scheme", value: scheme, coverage: "present", read, pointer,
      note: `${why} The control is exercised only after a ${scheme} signature check, so forging Ed25519 alone does not reach it. The verifier is unaudited per its publisher; not a claim of quantum safety.` });
    return { address, kind: "pq-signer", forge: "none", program, scheme, evidence: [ev],
      detail: `Post-quantum signer: acts through a ${scheme} verifier (${program.slice(0, 4)}…${program.slice(-4)}), so forging Ed25519 alone does not exercise it. Unaudited verifier.` };
  }

  /** Upgrade authority of a program: immutable, builtin, or a holder. */
  async programAuthority(programId: string): Promise<{ holder: KeyHolder; read: SourceResponse | null; pointer: string }> {
    const prog = await this.account(programId);
    const v = isOk(prog) ? ((result(prog) as { value?: { owner?: string; executable?: boolean } | null })?.value ?? null) : undefined;
    if (v === undefined) return { holder: { address: null, kind: "unknown", forge: null, evidence: [], detail: `Program account could not be read (${prog.error ?? "RPC error"}).` }, read: prog, pointer: "/result/value" };
    if (v === null) return { holder: { address: null, kind: "unknown", forge: null, evidence: [], detail: "No program account at this address." }, read: prog, pointer: "/result/value" };
    if (v.owner === NATIVE_LOADER) return { holder: { address: null, kind: "builtin", forge: "none", evidence: [], detail: "Builtin program: changes only through a validator release and a feature activation, not a single upgrade key." }, read: prog, pointer: "/result/value/owner" };
    if (v.owner && IMMUTABLE_LOADERS.has(v.owner)) return { holder: { address: null, kind: "immutable", forge: "none", evidence: [], detail: "Deployed with a non-upgradeable loader: no key can change the program." }, read: prog, pointer: "/result/value/owner" };
    if (v.owner !== LOADER_UPGRADEABLE) return { holder: { address: null, kind: "unknown", forge: null, evidence: [], detail: `Loader ${v.owner} is not interpreted here; not determined.` }, read: prog, pointer: "/result/value/owner" };
    const pb = bytesOf(v);
    if (!pb || pb.length < 36 || u32(pb, 0) !== 2) return { holder: { address: null, kind: "unknown", forge: null, evidence: [], detail: "Program account layout not recognised; not determined." }, read: prog, pointer: "/result/value/data" };
    const programData = key58(pb, 4);
    const pd = await this.account(programData, { offset: 0, length: 45 });
    const db = isOk(pd) ? bytesOf((result(pd) as { value?: unknown })?.value) : null;
    if (!db || db.length < 13 || u32(db, 0) !== 3) return { holder: { address: null, kind: "unknown", forge: null, evidence: [], detail: `Program data account ${programData} could not be read; not determined.` }, read: pd, pointer: "/result/value/data" };
    if (db[12] !== 1) return { holder: { address: null, kind: "immutable", forge: "none", evidence: [], detail: "Upgrade authority removed: the program can no longer be changed." }, read: pd, pointer: "/result/value/data (ProgramData.upgrade_authority_address)" };
    const authority = key58(db, 13);
    return { holder: await this.holder(authority, 1), read: pd, pointer: "/result/value/data (ProgramData.upgrade_authority_address)" };
  }
}

// ---------- CoinGecko: news, insights and the team's channels (#111, owner ask 10 Dec 12:56 Sydney) ----------

/** Words that mark an article or insight as about post-quantum security. */
export const PQ_TERMS = /post[- ]?quantum|quantum[- ](?:resist|safe|secur|proof|threat|comput|attack|ready|readiness)|\bPQC\b|falcon-?512|ML-DSA|winternitz|\bXMSS\b|SLH-DSA|MAYO-2|Q-Day/i;

export interface CgArticle { title: string; url?: string; postedAt: string; source?: string }
export interface CoinGeckoSignals {
  coinId: string | null;
  /** null: not available on this plan or not listed. */
  news: CgArticle[] | null;
  insights: CgArticle[] | null;
  networkNews: CgArticle[] | null;
  channels: { homepage?: string; twitter?: string; announcements: string[]; github: string[] } | null;
}

const asSource = (r: CgResponse): SourceResponse => ({ source: "solana-rpc", endpoint: r.path, query: r.query, status: r.status, body: r.body, retrievedAt: r.retrievedAt, digest: r.digest, synthetic: r.synthetic });
const coverageOf = (status: number): Observation["coverage"] => (status === 401 || status === 403 ? "unavailable_plan" : status === 429 ? "denied" : "missing");

function pqArticles(body: unknown, withDescription: boolean): CgArticle[] {
  const list = Array.isArray(body) ? body : Array.isArray((body as { data?: unknown })?.data) ? (body as { data: unknown[] }).data : [];
  return (list as Array<Record<string, unknown>>)
    .filter((a) => PQ_TERMS.test(`${String(a.title ?? "")} ${withDescription ? String(a.description ?? "") : ""}`))
    .map((a) => ({ title: String(a.title ?? ""), postedAt: String(a.posted_at ?? ""), ...(typeof a.url === "string" ? { url: a.url } : {}), ...(typeof a.source_name === "string" ? { source: a.source_name } : {}) }));
}

const listing = (xs: CgArticle[]) => xs.slice(0, 3).map((a) => `"${a.title}" (${a.source ?? "CoinGecko"}, ${a.postedAt.slice(0, 10)}${a.url ? `, ${a.url}` : ""})`).join("; ");

async function coingeckoSignals(client: CoinGeckoClient, asset: { mint: string; coinId?: string }, tracer: Tracer): Promise<CoinGeckoSignals> {
  const contract = await client.contract(asset.mint);
  const coinId = asset.coinId ?? (contract.status === 200 && typeof (contract.body as { id?: unknown })?.id === "string" ? (contract.body as { id: string }).id : null);
  const out: CoinGeckoSignals = { coinId, news: null, insights: null, networkNews: null, channels: null };
  // The team's official channels, where a roadmap would be published.
  if (contract.status === 200) {
    const l = ((contract.body as { links?: Record<string, unknown> })?.links ?? {}) as Record<string, unknown>;
    const first = (v: unknown) => (Array.isArray(v) ? (v.find((x) => typeof x === "string" && x) as string | undefined) : undefined);
    const all = (v: unknown) => (Array.isArray(v) ? (v.filter((x) => typeof x === "string" && x) as string[]) : []);
    out.channels = {
      ...(first(l.homepage) ? { homepage: first(l.homepage)! } : {}),
      ...(typeof l.twitter_screen_name === "string" && l.twitter_screen_name ? { twitter: `https://x.com/${l.twitter_screen_name}` } : {}),
      announcements: all(l.announcement_url).slice(0, 3),
      github: all((l.repos_url as { github?: unknown } | undefined)?.github).slice(0, 3),
    };
    const c = out.channels;
    tracer.record({ metric: "team_channels", unit: "links", value: c.homepage ?? c.twitter ?? null, coverage: c.homepage || c.twitter ? "present" : "missing", read: asSource(contract), pointer: "/links",
      note: `Where this token's team publishes (from CoinGecko): ${[c.homepage, c.twitter, ...c.announcements, ...c.github].filter(Boolean).join(", ") || "none listed"}. Check these for a post-quantum roadmap.` });
  }
  const news = async (id: string, metric: string, label: string) => {
    const r = await client.get("/news", { coin_id: id, per_page: "20" });
    const hits = r.status === 200 ? pqArticles(r.body, false) : null;
    tracer.record({ metric, unit: "articles", value: hits ? hits.length : null, coverage: hits ? "present" : coverageOf(r.status), read: asSource(r), pointer: "/ (titles matching post-quantum terms)",
      note: hits ? `${hits.length} of the latest CoinGecko News articles about ${label} mention post-quantum security${hits.length ? `: ${listing(hits)}` : ""}. A mention is not a plan.` : `CoinGecko News for ${label} answered HTTP ${r.status}${r.status === 401 || r.status === 403 ? " (needs an Analyst plan or above)" : ""}.` });
    return hits;
  };
  if (coinId) {
    out.news = await news(coinId, "cg_pq_news", "this coin");
    const ins = await client.get("/insights", { coin_id: coinId, per_page: "20" });
    out.insights = ins.status === 200 ? pqArticles(ins.body, true) : null;
    tracer.record({ metric: "cg_pq_insights", unit: "insights", value: out.insights ? out.insights.length : null, coverage: out.insights ? "present" : coverageOf(ins.status), read: asSource(ins), pointer: "/ (title or description matching post-quantum terms)",
      note: out.insights ? `${out.insights.length} of the latest CoinGecko Insights on this coin mention post-quantum security${out.insights.length ? `: ${listing(out.insights)}` : ""}.` : `CoinGecko Insights answered HTTP ${ins.status}.` });
  }
  out.networkNews = await news("solana", "cg_pq_news_solana", "Solana (the network every SPL token inherits)");
  return out;
}

function sourceOf(r: SourceResponse | null, pointer: string, fallback: string): Source {
  if (!r) return { endpoint: "derived", query: {}, pointer, retrievedAt: fallback, snapshotDigest: "0".repeat(64), synthetic: false };
  if (r.endpoint.startsWith("/")) return { endpoint: r.endpoint, query: r.query, pointer, retrievedAt: r.retrievedAt, snapshotDigest: r.digest, synthetic: r.synthetic };
  if (r.endpoint === "web") return { endpoint: `web ${r.query.url}`, query: {}, pointer, retrievedAt: r.retrievedAt, snapshotDigest: r.digest, synthetic: false };
  return { endpoint: `solana-rpc ${r.endpoint}`, query: r.query, pointer, retrievedAt: r.retrievedAt, snapshotDigest: r.digest, synthetic: r.synthetic };
}

function walk(h: KeyHolder, out: Set<string>) {
  if (h.kind === "wallet" && h.address) out.add(h.address);
  for (const m of h.members ?? []) walk(m, out);
  if (h.configAuthority) walk(h.configAuthority, out);
}

/** 86400 -> "1 day", 3600 -> "1 hour", 90 -> "90 s". */
export const duration = (s: number) => (s % 86_400 === 0 ? `${s / 86_400} day${s === 86_400 ? "" : "s"}` : s % 3_600 === 0 ? `${s / 3_600} hour${s === 3_600 ? "" : "s"}` : `${s} s`);

const fmtForge = (f: Forge) => (f === null ? "not determined" : f === "none" ? "no key can" : `${f} Ed25519 signature${f === 1 ? "" : "s"}`);

/**
 * Trace every key that controls `asset` and return the controls, the indicators and their
 * observations with provisional IDs (K1, K2, ...): place them into a pack with placeKeyExposure.
 * Never throws: a source without `chain` or a failed mint read gives an exposure with
 * every figure "not determined".
 */
export async function traceKeyExposure(asset: Pick<ConfirmedAsset, "mint"> & { coinId?: string }, sources: IndependentSources, budgetMs = TRACE_BUDGET_MS, coingecko?: CoinGeckoClient): Promise<KeyExposure> {
  const now = new Date().toISOString();
  const chain = sources.chain?.bind(sources);
  const tracer = new Tracer({ chain: chain ?? (async (method) => ({ source: "solana-rpc", endpoint: method, query: {}, status: 0, body: null, retrievedAt: now, digest: "0".repeat(64), synthetic: false, error: "no RPC source configured" })) }, budgetMs);
  const controls: Control[] = [];
  const mintRead = await tracer.call("getAccountInfo", [asset.mint, { encoding: "jsonParsed", commitment: "confirmed" }]);
  const mintValue = isOk(mintRead) ? ((result(mintRead) as { value?: { owner?: string; data?: { parsed?: { info?: Record<string, unknown> } } } | null })?.value ?? null) : undefined;
  const info = mintValue?.data?.parsed?.info;

  const direct: Array<{ role: string; label: string; address: string | null; pointer: string }> = [];
  if (info) {
    direct.push({ role: "mint_authority", label: "Mint authority (can create tokens)", address: typeof info.mintAuthority === "string" ? info.mintAuthority : null, pointer: "/result/value/data/parsed/info/mintAuthority" });
    direct.push({ role: "freeze_authority", label: "Freeze authority (can freeze holder accounts)", address: typeof info.freezeAuthority === "string" ? info.freezeAuthority : null, pointer: "/result/value/data/parsed/info/freezeAuthority" });
    for (const [i, e] of ((Array.isArray(info.extensions) ? info.extensions : []) as Array<{ extension?: string; state?: Record<string, unknown> }>).entries()) {
      for (const [k, v] of Object.entries(e.state ?? {})) {
        const role = `${e.extension}.${k}`;
        if (/authority$/i.test(k) || role === "permanentDelegate.delegate") {
          if (typeof v === "string" || v === null) direct.push({ role, label: EXTENSION_LABEL[role] ?? `${e.extension} ${k}`, address: v, pointer: `/result/value/data/parsed/info/extensions/${i}/state/${k}` });
        }
      }
      if (e.extension === "transferHook" && typeof e.state?.programId === "string") tracer.addProgram(e.state.programId, "runs on every transfer of this token (transfer hook)");
    }
  }

  // Metaplex metadata (legacy SPL tokens and many Token-2022 tokens): its update authority can rename and rebrand the token.
  let metadata: { read: SourceResponse; parsed: ReturnType<typeof parseMetaplexMetadata>; address: string } | null = null;
  if (info) {
    const address = metadataAddress(asset.mint);
    const read = await tracer.account(address);
    const value = isOk(read) ? (result(read) as { value?: { owner?: string } | null })?.value : undefined;
    if (value && value.owner === METAPLEX_METADATA) metadata = { read, parsed: parseMetaplexMetadata(bytesOf(value) ?? new Uint8Array()), address };
  }

  if (!info) {
    const why = mintValue === null ? "No account at this mint address." : `Mint account could not be read (${mintRead.error ?? "RPC error"}).`;
    const id = tracer.record({ metric: "control_mint_account", unit: "account", value: null, coverage: mintValue === null ? "missing" : "denied", read: mintRead, pointer: "/result/value", note: `${why} Control keys not determined.` });
    controls.push({ role: "mint_account", label: "Mint account", scope: "token", observationId: id, holder: { address: null, kind: "unknown", forge: null, evidence: [id], detail: why } });
  } else {
    const programId = mintValue?.owner;
    if (programId) tracer.addProgram(programId, programId === TOKEN_2022 ? "owns this mint; shared by every Token-2022 token" : programId === TOKEN_LEGACY ? "owns this mint; shared by every SPL token" : "owns this mint");
    for (const d of direct) {
      const holder: KeyHolder = d.address ? await tracer.holder(d.address, 0) : { address: null, kind: "none", forge: "none", evidence: [], detail: "Not set: no key holds this power." };
      const id = tracer.record({ metric: `control_${d.role}`, unit: "authority", value: d.address ?? "none", coverage: d.address ? "present" : "null", read: mintRead, pointer: d.pointer,
        note: `${d.label}. ${holder.detail} Fewest signatures to exercise it: ${fmtForge(holder.forge)}.` });
      controls.push({ role: d.role, label: d.label, scope: "token", observationId: id, holder });
    }
    if (metadata) {
      const p = metadata.parsed;
      let holder: KeyHolder;
      if (!p) holder = { address: null, kind: "unknown", forge: null, evidence: [], detail: "Metadata account layout not recognised; not determined." };
      else if (p.mutable === false) holder = { address: p.updateAuthority, kind: "immutable", forge: "none", evidence: [], detail: "Metadata is marked immutable: the update authority can no longer change it." };
      else {
        const h = await tracer.holder(p.updateAuthority, 0);
        holder = p.mutable === null ? { ...h, detail: `${h.detail} (Mutability flag not read; treated as mutable.)` } : h;
      }
      const id = tracer.record({ metric: "control_metadata_update_authority", unit: "authority", value: p?.updateAuthority ?? null, coverage: p ? "present" : "missing", read: metadata.read, pointer: "/result/value/data (Metadata.update_authority)",
        note: `Metaplex metadata update authority (can change name, symbol and image) at ${metadata.address}. ${holder.detail} Fewest signatures: ${fmtForge(holder.forge)}.` });
      controls.push({ role: "metadata_update_authority", label: "Metadata update authority (can change name, symbol and image)", scope: "token", observationId: id, holder });
    }
  }

  // Program upgrade authorities: processed as found, since tracing one can reveal another (e.g. a Squads-held authority).
  const done = new Set<string>();
  for (let guard = 0; guard < MAX_PROGRAMS; guard++) {
    const next = [...tracer.programs.keys()].find((p) => !done.has(p));
    if (!next) break;
    done.add(next);
    const { holder, read, pointer } = await tracer.programAuthority(next);
    const name = PROGRAM_NAME[next] ?? `Program ${next.slice(0, 4)}…${next.slice(-4)}`;
    const why = tracer.programs.get(next)!;
    const id = tracer.record({ metric: "control_program_upgrade_authority", unit: "authority", value: holder.address ?? (holder.kind === "unknown" ? null : holder.kind), coverage: holder.kind === "unknown" ? "missing" : "present", read, pointer,
      note: `${name} (${next}) ${why}. Upgrade authority: ${holder.detail} Fewest signatures: ${fmtForge(holder.forge)}.` });
    controls.push({ role: `program_upgrade:${next}`, label: `${name} upgrade authority (${why})`, scope: "program", observationId: id, holder });
  }

  // Which known post-quantum verifier programs exist on mainnet right now (#111): read, not assumed.
  const ids0 = PQ_VERIFIERS.map((v) => v.programId);
  const live = await tracer.call("getMultipleAccounts", [ids0, { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 0 } }]);
  const liveValues = isOk(live) ? ((result(live) as { value?: Array<{ executable?: boolean } | null> } | undefined)?.value ?? null) : null;
  const verifiersLive = liveValues ? PQ_VERIFIERS.filter((_, i) => liveValues[i]?.executable).map((v) => `${v.scheme} (${v.label})`) : [];
  tracer.record({
    metric: "pq_verifiers_live", unit: "programs", value: liveValues ? verifiersLive.length : null, coverage: liveValues ? "present" : "missing", read: live, pointer: "/result/value[*].executable",
    note: liveValues
      ? `Known post-quantum verifier programs deployed on mainnet: ${verifiersLive.length ? verifiersLive.join("; ") : "none"} of ${PQ_VERIFIERS.length} checked (${PQ_VERIFIERS.map((v) => v.scheme).join(", ")}). Not yet checkable: ${PQ_SCHEMES_WITHOUT_PROGRAM.join("; ")}. Register dated ${PQ_REGISTER_DATE}.`
      : `Could not read whether the known post-quantum verifier programs are deployed (${live.error ?? "RPC error"}).`,
  });
  // The issuer's published plan, from the dated register (web research, cited); absent means none found, not none made.
  const plan = TEAM_PLANS[asset.mint] ?? null;
  const planText = plan ? `${plan.team}, ${plan.published}: ${plan.summary}` : `No post-quantum plan from this token's team found by web search as of ${PQ_REGISTER_DATE}. Network level: ${NETWORK_PLAN.summary}`;
  const planRead: SourceResponse = { source: "solana-rpc", endpoint: "web", query: { url: plan?.url ?? NETWORK_PLAN.url }, status: 200, body: planText, retrievedAt: `${PQ_REGISTER_DATE}T00:00:00Z`, digest: digestText(planText), synthetic: false };
  tracer.record({ metric: "team_pq_plan", unit: "statement", value: plan ? plan.status : "none found", coverage: "present", read: planRead, pointer: plan ? "(dated register: published statement)" : "(dated register: no entry)", note: planText });

  const cg = coingecko ? await coingeckoSignals(coingecko, asset, tracer) : undefined;

  const token = controls.filter((c) => c.scope === "token");
  const progs = controls.filter((c) => c.scope === "program");
  const tk = cheapest(token.map((c) => c.holder.forge));
  const pg = cheapest(progs.map((c) => c.holder.forge));
  const exposed = new Set<string>();
  for (const c of token) walk(c.holder, exposed);
  const exposedP = new Set<string>();
  for (const c of progs) walk(c.holder, exposedP);
  const ids = (cs: Control[]) => cs.map((c) => c.observationId);
  const indicator = (metric: string, value: Forge | number, inputs: string[], note: string) => tracer.record({
    metric, unit: metric.startsWith("pq_exposed") ? "keys" : "signatures", value: value === null ? null : value, coverage: value === null ? "missing" : "present", read: null, pointer: "(derived)", note,
    derivation: { formula: metric.startsWith("pq_exposed") ? `distinct Ed25519 wallets in ${inputs.map((i) => `[${i}]`).join(", ")}` : `min over ${inputs.map((i) => `[${i}]`).join(", ")}`, inputs, rounding: "exact count" },
  });
  if (token.length) {
    indicator("pq_exposed_keys", exposed.size, ids(token), `Distinct Ed25519 wallet keys that can take part in this token's own controls. Each address is its public key, already on-chain. ${PQ_CONTEXT}`);
    indicator("pq_min_forged_keys", tk.forge, ids(token), `Fewest Ed25519 signatures that would exercise any of this token's own controls${tk.forge === "none" ? ": none, no key holds a live control" : ""}.${tk.partial ? " Some controls were not determined, so this is an upper bound." : ""} ${PQ_CONTEXT}`);
  }
  if (progs.length) {
    indicator("pq_exposed_keys_programs", exposedP.size, ids(progs), "Distinct Ed25519 wallet keys behind the upgrade authorities of the programs this token depends on. Shared by every account on those programs: systemic, not specific to this token.");
    indicator("pq_min_forged_keys_programs", pg.forge, ids(progs), `Fewest Ed25519 signatures that would upgrade a program this token depends on (systemic).${pg.partial ? " Some were not determined, so this is an upper bound." : ""}`);
  }

  const observations: Observation[] = tracer.pending.map((p, i) => ({
    id: tracer.id(i), chain: "solana", mint: asset.mint, metric: p.metric, unit: p.unit, value: p.value, coverage: p.coverage,
    source: sourceOf(p.read, p.pointer, now), note: p.note, ...(p.derivation ? { derivation: p.derivation } : {}),
  }));
  let pqSigners = 0;
  const countPq = (h: KeyHolder) => { if (h.kind === "pq-signer") pqSigners++; h.members?.forEach(countPq); if (h.configAuthority) countPq(h.configAuthority); };
  controls.forEach((c) => countPq(c.holder));
  return {
    controls, exposedKeys: [...exposed], exposedProgramKeys: [...exposedP], minForged: tk.forge, minForgedPrograms: pg.forge, partial: tk.partial || pg.partial,
    pqSigners, verifiersLive, teamPlan: plan ? { ...plan, registerDate: PQ_REGISTER_DATE } : null, network: NETWORK_PLAN, ...(cg ? { coingecko: cg } : {}), observations, note: PQ_CONTEXT,
  };
}

/**
 * Append the trace's observations to the Safety pack, renumbered after its existing ones
 * (so every earlier evidence ID keeps its meaning), and return the exposure with the new IDs.
 */
export function placeKeyExposure(exp: KeyExposure, pack: EvidencePack): KeyExposure {
  const start = pack.observations.length;
  const map = new Map(exp.observations.map((o, i) => [o.id, `S${start + i + 1}`]));
  const re = (s: string) => s.replace(/\[K(\d+)\]/g, (m, n: string) => `[${map.get(`K${n}`) ?? m.slice(1, -1)}]`);
  const id = (k: string) => map.get(k) ?? k;
  const holder = (h: KeyHolder): KeyHolder => ({
    ...h, evidence: h.evidence.map(id),
    ...(h.members ? { members: h.members.map(holder) } : {}),
    ...(h.configAuthority ? { configAuthority: holder(h.configAuthority) } : {}),
  });
  const observations = exp.observations.map((o) => ({
    ...o, id: id(o.id), ...(o.note ? { note: re(o.note) } : {}),
    ...(o.derivation ? { derivation: { ...o.derivation, formula: re(o.derivation.formula), inputs: o.derivation.inputs.map(id) } } : {}),
  }));
  pack.observations.push(...observations);
  return { ...exp, observations, controls: exp.controls.map((c) => ({ ...c, observationId: id(c.observationId), holder: holder(c.holder) })) };
}

/** Trace observations the specialist never sees: plumbing behind a row, or text from outside sources. */
const SPECIALIST_HIDDEN = new Set(["control_account", "control_vault_match", "control_program", "multisig_threshold", "pq_exposed_keys_programs", "pq_verifiers_live", "cg_pq_insights", "team_channels", "control_mint_account"]);
const SPECIALIST_NOTE: Record<string, string> = {
  pq_min_forged_keys: "Fewest Ed25519 signatures that would exercise one of this token's own controls; \"none\" = no key holds a live control; null = not determined. Exposure indicator, not a prediction.",
  pq_exposed_keys: "Distinct Ed25519 wallet keys behind this token's own controls; each address is its public key, already on-chain.",
  pq_min_forged_keys_programs: "Fewest Ed25519 signatures that would upgrade a program this token depends on; systemic, shared by every token on that program.",
  team_pq_plan: "Issuer's post-quantum plan from a dated, cited register: published, comment-only or none found.",
  cg_pq_news: "Recent CoinGecko News articles on this coin that mention post-quantum security; a mention is not a plan.",
  cg_pq_news_solana: "Recent CoinGecko News articles on Solana that mention post-quantum security.",
};

/**
 * How a control-key observation is shown to a model-backed specialist (#111): short notes and
 * no third-party text (article titles, plan summaries), so its answer stays inside its token cap
 * and an upstream title can't steer it. Returns null to leave the observation out; the claim
 * checker still validates against the full pack. Other observations pass unchanged.
 */
export function specialistObservation<T extends { metric: string; note?: string }>(o: T): T | null {
  if (!/^(control_|pq_|team_|cg_pq|multisig_)/.test(o.metric)) return o;
  if (SPECIALIST_HIDDEN.has(o.metric)) return null;
  const fixed = SPECIALIST_NOTE[o.metric];
  if (fixed) return { ...o, note: fixed };
  const first = (o.note ?? "").split(/(?<=\.)\s/).slice(0, 2).join(" ");
  return { ...o, note: first.length > 220 ? `${first.slice(0, 217)}…` : first };
}
