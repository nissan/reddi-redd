# Reddi-REDD

Due diligence for Solana tokens built on CoinGecko data. A researcher confirms the exact mint, AI specialist agents analyse CoinGecko market, pool and holder evidence, and a claim checker ties every number in the brief to the CoinGecko field it came from. The specialists are paid on Solana per call through an existing payment rail (see [Payments](#payments-supporting-layer)); that rail supports the workflow but is not the subject of this entry.

Live app (Solana devnet payments, live CoinGecko data): https://reddi-redd-web.vercel.app

## Start or resume

The [delivery tracker](https://github.com/nissan/reddi-redd/issues/1) links the outcome contracts. The repository handoff is being introduced under [issue 2](https://github.com/nissan/reddi-redd/issues/2). If this checkout contains only this README, use the [bootstrap branch](https://github.com/nissan/reddi-redd/tree/workbench/bootstrap-handoff) for the handoff until its pull request lands.

In a checkout with the delivery kit, open `AGENTS.md` (Claude starts with `CLAUDE.md`), then `handoff/START-HERE.md`. Run `python3 -B scripts/check.py` to check the delivery records. The current deliverable is a design and handoff. Product execution evidence belongs on the corresponding outcome issues.

## Run the demo

Node 20 or newer. No keys are needed for the fixture demo.

```bash
npm install
npm run demo                               # synthetic fixtures: search "ACME", confirm candidate 1, print a cited brief
npm run demo -- --query ACME               # lists two "ACME" mints and stops: you must confirm one
npm run demo -- --query ACME --select 2    # the mint-only token with a live mint authority (planner adds a deep Safety pass)
npm run demo -- --query nothingburger      # no match: asks for a mint, hires nobody
npm test
```

With a CoinGecko key, copy `.env.example` to `.env`, set `COINGECKO_API_KEY` and `COINGECKO_PLAN`, and add `--live` with a real `--query` or `--mint`.

Fixture runs are labelled **synthetic** in every citation. They prove the pipeline, not any market fact.

## How CoinGecko API is used

The orchestrator, not the specialists, calls CoinGecko, so every figure can be checked against its source:

| Step | Endpoint |
|---|---|
| Find candidates for a name | `/onchain/search/pools` (network `solana`) |
| Anchor the confirmed mint | `/onchain/networks/solana/tokens/{mint}/pools` |
| Listed-coin join (optional) | `/coins/solana/contract/{mint}`, `/coins/markets` |
| Safety baseline | `/onchain/networks/solana/tokens/{mint}/info` |
| Deep Safety pass (Analyst) | `/onchain/networks/solana/tokens/{mint}/top_holders` |

Each figure becomes an observation with its endpoint, JSON pointer, retrieval time and response digest. A deterministic claim checker withholds any sentence whose numbers don't match the cited observation's value, unit and mint. Missing, explicitly null and plan-restricted fields are reported as such and never inferred.

## How Solana is used

Briefs are about Solana assets: mints and pools on Solana mainnet, found and analysed through CoinGecko's Solana on-chain endpoints. Solana is also where the specialists get paid, as described below.

## Payments (supporting layer)

The specialists (market, liquidity, safety, and the composer) are separate paid agents. To pay them per call without trusting each other, this project uses the Reddi Agent Protocol (RAP), a payment rail on Solana that we built before the hackathon and use here as a dependency (`@redditech/provider-kit`). It is plumbing for the CoinGecko workflow, not the hackathon work itself.

1. **Budget opens.** Before any agent is hired, the researcher locks a small USDC amount in a Budget account on Solana. Only the listed specialist providers can draw from it, and only for this run.
2. **Metered calls.** Each specialist call is charged for the model tokens actually used (no flat fee) and returns a receipt the provider signed that names this Budget. The brief marks each receipt as verified or not and shows the charge.
3. **Budget closes.** When the brief is done the Budget closes and unspent USDC returns. The brief links the open and close transactions on Solana Explorer.

On the hosted app every run is paid in devnet test USDC from a server demo wallet with a daily cap, so judges spend nothing. The synthetic mode (`npm run demo`, or "Synthetic run" in the app) runs the same CoinGecko-to-brief pipeline with no payments.

## Built during the hackathon

This repository was created on 4 December 2026. Everything in `src/`, `fixtures/` and `test/` is new. Reddi Agent Protocol (the payment rail) is a pre-existing dependency.
