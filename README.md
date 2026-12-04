# Reddi-REDD

Receipted due diligence on Solana. A researcher confirms a mint, delegates a RAP Budget, and checks the evidence for each market figure and the signed charge for each specialist.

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

Briefs are about Solana assets (mints and pools on Solana mainnet). Each specialist is a paid provider on Reddi Agent Protocol, paid from the researcher's delegated USDC Budget with a signed receipt per call, on devnet for judges and on mainnet for the recorded paid run. The payment integration is in progress; see the [tracker](https://github.com/nissan/reddi-redd/issues/1).

## Built during the hackathon

This repository was created on 4 December 2026. Everything in `src/`, `fixtures/` and `test/` is new. Reddi Agent Protocol (the payment rail) is a pre-existing dependency.
