#!/usr/bin/env node
/**
 * npm run verify -- fixtures/runs/<run>.json            offline: signatures, hashes, charges, brief
 * npm run verify -- fixtures/runs/<run>.json --online   also confirm the Budget transactions and
 *                                                       provider registrations on public RPC
 *
 * Needs no key, keypair, Budget or .env, and reads none.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { Recording } from "../verify/recording.ts";
import { formatUnits, jsonRpc, PUBLIC_RPC, verifyOnline, verifyRecording } from "../verify/verify.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    online: { type: "boolean", default: false },
    rpc: { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
});

const file = positionals[0];
if (values.help || !file) {
  console.log(`Usage: npm run verify -- <recorded-run.json> [--online] [--rpc <public RPC URL>]

Checks a recorded paid run without keys or funds: each receipt's signature against the
provider's published wallet, the request and response hashes, each charge recomputed from
its tokens and the provider's published rates, and the brief's Payments section.
--online also confirms the Budget's open and close transactions and each provider's
registration on the run's network (default: the network's public RPC).
Exits 0 only if every check passes.`);
  process.exit(file ? 0 : 2);
}

let rec: Recording;
try {
  rec = JSON.parse(readFileSync(file, "utf8")) as Recording;
} catch (e) {
  console.error(`Cannot read ${file}: ${(e as Error).message}`);
  process.exit(2);
}

const r = verifyRecording(rec);
const cur = r.currency;
console.log(`Recorded run on ${r.network}, Budget ${r.budget}`);
for (const c of r.calls) {
  const mark = c.errors.length === 0 ? "PASS" : "FAIL";
  if (c.status !== 200) {
    console.log(`${mark}  ${c.role.padEnd(9)} failed call (HTTP ${c.status}), not charged`);
  } else {
    console.log(
      `${mark}  ${c.role.padEnd(9)} ${formatUnits(c.chargedUnits)} ${cur}  ${String(c.inputTokens).padStart(5)} in / ${String(c.outputTokens).padStart(5)} out  ` +
        `signature ${c.signatureValid ? "valid" : "INVALID"}, charge ${c.chargedUnits === c.expectedUnits ? "recomputes" : "DOES NOT recompute"}  provider ${c.provider}`,
    );
  }
  for (const e of c.errors) console.log(`        receipt ${c.index + 1} (${c.role}): ${e}`);
}
for (const e of r.errors) console.log(`FAIL  ${e}`);
console.log(`Total charged ${formatUnits(r.totalUnits)} ${cur} over ${r.calls.filter((c) => c.status === 200).length} receipt(s)`);

let ok = r.ok;
if (values.online) {
  const url = values.rpc ?? PUBLIC_RPC[rec.network];
  console.log(`On chain (${url}):`);
  const checks = await verifyOnline(rec, jsonRpc(url));
  for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.label}: ${c.detail}`);
  ok = ok && checks.every((c) => c.ok);
}
console.log(ok ? "VERIFIED" : "NOT VERIFIED");
process.exit(ok ? 0 : 1);
