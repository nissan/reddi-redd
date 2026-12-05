import { test } from "node:test";
import assert from "node:assert/strict";
import { parseProviderConfig, providerAdlText } from "@redditech/provider-kit";
import { configFor, PROVIDERS, type ProviderName } from "../lib/providers.ts";

// A well-formed, unfunded address used only to parse configs.
const WALLET = "F8ZJwgFP3Nihc39goyHXNfdTtgMauw6bEMjSpn6P94Lp";
const NAMES = Object.keys(PROVIDERS) as ProviderName[];
const env = (network: string) => ({
  PROVIDERS_NETWORK: network,
  PROVIDERS_PUBLIC_ORIGIN: "https://redd.example.com",
  OPENROUTER_API_KEY: "test",
  OPENROUTER_MAINNET_API_KEY: "test",
  SOLANA_RPC_URL: "https://rpc.example.com",
  ...Object.fromEntries(NAMES.map((n) => [`${PROVIDERS[n].prefix}_WALLET`, WALLET])),
});

for (const name of NAMES) {
  test(`${name} devnet config parses, publishes the decided floor and passes ADL`, () => {
    const cfg = configFor(name, env("devnet"));
    assert.ok(cfg.ok, cfg.ok ? "" : cfg.message);
    if (!cfg.ok) return;
    assert.equal(cfg.file.publicUrl, `https://redd.example.com/${name}`);
    const parsed = parseProviderConfig(cfg.file, env("devnet"));
    assert.ok(parsed.ok, parsed.ok ? "" : parsed.errors.join("; "));
    if (!parsed.ok) return;
    assert.equal(parsed.config.terms.price.inputPerMillion, "0.05");
    assert.equal(parsed.config.terms.price.outputPerMillion, "0.10");
    assert.equal(parsed.config.upstream.mock, false);
    assert.equal(parsed.config.appUrl, "https://devnet.agent-protocol.reddi.tech", "devnet lists in the devnet app, not mainnet");
    const adl = providerAdlText(parsed.config);
    assert.equal(adl.report.status, "pass", JSON.stringify(adl.report.missingFieldsByLevel));
    assert.ok(adl.report.achievedLevel >= 3);
    assert.match(adl.text, /budget/i, "ADL states that Budgets are accepted");
  });

  test(`${name} mainnet refuses to start on a placeholder price`, () => {
    const cfg = configFor(name, env("mainnet"));
    assert.equal(cfg.ok, false);
    if (cfg.ok) return;
    assert.match(cfg.message, /placeholder/);
  });
}

test("a missing wallet or bad origin refuses before any key is read", () => {
  const e = env("devnet");
  delete (e as Record<string, string>).MARKET_WALLET;
  assert.equal(configFor("market", e).ok, false);
  assert.equal(configFor("market", { ...env("devnet"), PROVIDERS_PUBLIC_ORIGIN: "http://x.com" }).ok, false);
  assert.equal(configFor("market", { ...env("devnet"), PROVIDERS_NETWORK: "testnet" }).ok, false);
});
