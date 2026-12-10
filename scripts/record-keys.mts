/**
 * Record the Solana RPC answers the control-key trace (#111) needs, as replayable fixtures.
 *
 *   npx tsx scripts/record-keys.mts --synthetic                 # ACME fixtures from the in-memory chain
 *   REDD_MAINNET_RPC_URL=... npx tsx scripts/record-keys.mts --live <mint> [<mint>...] --out <dir>
 *
 * Read-only: getAccountInfo, getMultipleAccounts, getSignaturesForAddress, getTransaction.
 * The RPC URL is never written; responses go to <dir>/keys-<n>.json with keys in <dir>/index.json.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chainKey, HttpSources, type IndependentSources } from "../src/verify/sources.ts";
import { TOKEN_2022, TOKEN_LEGACY, SQUADS_V4, metadataAddress, squadsVault, traceKeyExposure } from "../src/verify/keys.ts";
import { ChainModel } from "../test/chain-model.ts";

const args = process.argv.slice(2);
const out = args.includes("--out") ? args[args.indexOf("--out") + 1]! : "fixtures/crosscheck";
const recorded: Array<{ key: string; body: unknown; status: number }> = [];

function recording(src: IndependentSources): IndependentSources {
  return {
    ...src,
    chain: async (method, params) => {
      const r = await src.chain!(method, params);
      recorded.push({ key: chainKey(method, params), body: r.body, status: r.status });
      return r;
    },
  };
}

const ACME_P = "F8ZJwgFP3Nihc39goyHXNfdTtgMauw6bEMjSpn6P94Lp";
const ACME_M = "7Mt9dQr4hN8U2jDy22qiixiBYJNv7LybExtBRVY6wtYz";

let mints: string[];
let src: IndependentSources;
if (args.includes("--synthetic")) {
  // ACME (pools): legacy SPL, mint and freeze renounced; mutable metadata held by a Squads 2-of-3 vault.
  // ACME (meme): Token-2022 with a wallet mint authority and permanent delegate, and a metadata authority PDA nobody can identify.
  const c = new ChainModel("2026-12-04T09:00:07Z", true);
  c.immutableProgram(TOKEN_LEGACY);
  c.upgradeable(TOKEN_2022, ChainModel.wallet("synthetic token-2022 upgrader"));
  c.upgradeable(SQUADS_V4, ChainModel.wallet("synthetic squads upgrader"));
  c.mint(ACME_P, TOKEN_LEGACY, {});
  const ms = ChainModel.pda("acme treasury multisig", SQUADS_V4);
  const vault = squadsVault(ms, 0);
  const members = ["ops", "cto", "ceo"].map((s) => ChainModel.wallet(`acme ${s}`));
  c.squads(ms, { threshold: 2, members: members.map((key) => ({ key })), timeLock: 86_400 });
  c.metaplex(metadataAddress(ACME_P), ACME_P, vault, true);
  c.activity(vault, "SyntheticAcmeVaultTx1111111111111111111111111111111111111111111111111111111111", [members[0]!, ms, vault, ChainModel.pda("acme proposal", SQUADS_V4), SQUADS_V4], [SQUADS_V4]);
  const issuer = ChainModel.wallet("acme meme issuer");
  c.mint(ACME_M, TOKEN_2022, {
    mintAuthority: issuer,
    extensions: [
      { extension: "permanentDelegate", state: { delegate: issuer } },
      { extension: "metadataPointer", state: { authority: null, metadataAddress: ACME_M } },
      { extension: "tokenMetadata", state: { updateAuthority: ChainModel.pda("acme meme metadata"), mint: ACME_M, name: "ACME", symbol: "ACME", uri: "", additionalMetadata: [] } },
    ],
  });
  mints = [ACME_P, ACME_M];
  src = c.sources();
} else if (args.includes("--live")) {
  const url = process.env.REDD_MAINNET_RPC_URL;
  if (!url) throw new Error("set REDD_MAINNET_RPC_URL");
  mints = args.slice(args.indexOf("--live") + 1).filter((a) => !a.startsWith("--") && a !== out);
  src = new HttpSources({ rpcUrl: url, timeoutMs: 8000 });
} else throw new Error("--synthetic or --live <mint...>");

for (const mint of mints) {
  const exp = await traceKeyExposure({ mint }, recording(src));
  console.log(`${mint}: ${exp.controls.length} controls, ${exp.exposedKeys.length} exposed keys, fewest to forge ${exp.minForged}, programs ${exp.minForgedPrograms}${exp.partial ? " (partial)" : ""}`);
  for (const k of exp.controls) console.log(`  ${k.scope.padEnd(7)} ${k.role.padEnd(40)} ${k.holder.kind.padEnd(10)} ${String(k.holder.forge).padEnd(14)} ${k.holder.address ?? ""}`);
}

mkdirSync(out, { recursive: true });
const indexFile = join(out, "index.json");
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, "utf8")) : { synthetic: false, retrievedAt: new Date().toISOString(), responses: {} };
const prefix = args.includes("--synthetic") ? "keys-acme" : "keys";
const seen = new Set<string>();
let n = 0;
for (const r of recorded) {
  if (seen.has(r.key)) continue;
  seen.add(r.key);
  const file = `${prefix}-${String(++n).padStart(2, "0")}.json`;
  writeFileSync(join(out, file), JSON.stringify(r.body, null, 2) + "\n");
  index.responses[r.key] = r.status === 200 ? { file } : { status: r.status };
}
writeFileSync(indexFile, JSON.stringify(index, null, 2) + "\n");
console.log(`recorded ${n} responses into ${out}`);
