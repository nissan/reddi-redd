# [REDD-004] Let a researcher confirm which Solana asset the brief covers

[GitHub issue #5](https://github.com/nissan/reddi-redd/issues/5) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Explicit mapping prevents a plausible brief about the wrong token.

## User story
As a researcher, I want to see the tokens, mints and pools behind a project name so the specialists investigate the asset I meant.

## Use case · UC-004
Search CoinGecko by name on Solana, show identifiable candidates and provenance, request a selection or mint, then bind Market, Liquidity and Safety evidence packs to the confirmed mapping. Include retrieval time, source endpoint or public link, field, unit and value. Degrade gracefully when Analyst-only data is absent.

## Preconditions and dependencies
#2

**Target window (Sydney)** · 6 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Let a researcher confirm which Solana asset the brief covers

  @SC-004-01
  Scenario: Confirm an ambiguous name
    Given two Solana candidates match a project name
    When the researcher selects a mint and confirms its pools
    Then all specialist evidence refers to that confirmed mapping and timestamps

  @SC-004-02
  Scenario: Recover from a mapping miss
    Given a name has no supported match
    When the researcher submits the name
    Then the UI requests a mint and no provider is hired
    And a resolvable mint returns to confirmation

  @SC-004-03
  Scenario: Preserve a missing source field
    Given the confirmed asset has no available holder statistic
    When the safety pack is built
    Then the field is labelled unavailable and no value is inferred
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Select reproducible Solana examples and design the shared evidence-pack schema.
- [ ] **Build** · Deliver UC-004 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Pinned fixtures for ambiguous, missing and confirmed assets, a live sample response with secrets removed, and a capture showing mapping before hiring.

## Design review · 4 December 2026
Server-side requests below use the CoinGecko v3 base for the configured plan. The market-data network remains Solana mainnet on both settlement paths.

| Purpose | Route and key inputs | Decision or output |
|---|---|---|
| Discover a project | GET /onchain/search/pools with query, network=solana and include=base_token,quote_token,dex | Group by exact mint, show name, address, pool and DEX. A typed mint bypasses name search. Require user confirmation; a name can represent multiple project tokens. |
| Anchor the mint | GET /onchain/networks/solana/tokens/{mint}/pools | Verify the mint is actually the base or quote. Keep on-chain-only candidates; a CoinGecko coin ID is optional. |
| Join listed-coin data | GET /coins/solana/contract/{mint}, then /coins/markets?ids={id}&vs_currency=usd | Optional join for aggregate USD price, reported market cap, 24h volume and observation time. A 404 on the listing join leaves the confirmed on-chain asset intact. |
| Market history | GET /coins/{id}/market_chart?vs_currency=usd&days=7 for listed history; otherwise /onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=usd&token={mint} | Distinguish aggregate market observations from a particular pool’s candle. Set the target mint explicitly so quote-side tokens are not inverted. Label gap, window and currency. |
| Liquidity evidence | The confirmed mint’s pools response | Select the deepest returned eligible pool by reserve_in_usd; record pool address, DEX, reserve, volume_usd.h24 and applicable transaction window. De-duplicate addresses. A selected pool is a sample and does not imply protocol-wide TVL or executable slippage. |
| Safety baseline | GET /onchain/networks/solana/tokens/{mint}/info | Timestamped mint/freeze authority and holder distribution where present. Distinguish missing, null, unknown and explicit no. Treat provider score as a third-party indicator. |
| Deep enrichment | GET /onchain/networks/solana/tokens/{mint}/top_holders | Analyst+ and coverage permitting. Report concentration of reported addresses with source time; do not infer beneficial ownership or misconduct. |

An observation carries chain, mint, optional pool/coin ID, metric, unit, value, source path/query without credentials, field pointer, observation time when provided, retrieval time, snapshot digest and coverage. For a derived value preserve formula, inputs and rounding. Deduplicate requests within the run, cache by network/endpoint/params according to endpoint update intervals, propagate upstream 429/backoff, and label the age of cached data. A listed liquid token, a mint-only token, a symbol collision, sparse pool, quote-side token and stale/denied response form the fixture set. Choose the live mint by an actual probe; no fixture is live evidence.

[Pool discovery](https://docs.coingecko.com/reference/search-pools) · [Mint pools](https://docs.coingecko.com/reference/top-pools-contract-address) · [Contract lookup](https://docs.coingecko.com/reference/coins-contract-address) · [Markets](https://docs.coingecko.com/reference/coins-markets) · [History](https://docs.coingecko.com/reference/coins-id-market-chart) · [OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) · [Safety info](https://docs.coingecko.com/reference/token-info-contract-address) · [Analyst holders](https://docs.coingecko.com/reference/top-token-holders-token-address)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
