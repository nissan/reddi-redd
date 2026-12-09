# [REDD-042] Cross-check each specialist's CoinGecko figures against free independent sources

[GitHub issue #99](https://github.com/nissan/reddi-redd/issues/99) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Every figure in a brief cites its CoinGecko source, and the sentence audit proves a finding repeats that source faithfully. It does not prove the source itself is right. A stale price, a self-reported supply or a pool that has drained since CoinGecko last indexed it passes every check today. If the Researcher recomputes the same figures from free independent sources (Jupiter, DexScreener, Pyth, Solana RPC) and each specialist's section comes back with per-figure drift and a confidence flag, the brief can tell a reader *which* CoinGecko figures were independently confirmed and lower its confidence where they disagree. CoinGecko stays the primary source; this is a verification layer.

**Cheapest test.** Replay one recorded JUP brief with an injected 20% price disagreement. Baseline: today's brief shows the figure with no warning.

## User story
As a researcher reading a brief, I want to see which CoinGecko figures an independent source confirmed and which drift, so I know how far to trust each finding.

## Use case · UC-042
1. Owner asked (10 Dec Sydney): for each specialist's CoinGecko data, find free sources and write functions computing equivalent values, returning alignment/drift and a confidence flag to the Researcher.
2. After the packs are built, the Researcher runs one cross-checker per role over free sources:
   - **Market:** price (Jupiter Price v3; Pyth Hermes when a feed exists), 24h change (Jupiter / DexScreener), total supply (RPC `getTokenSupply`), FDV (Jupiter price × on-chain supply), market cap (DexScreener; low confidence), 24h volume (sum of DexScreener pairs; lower bound, CEX volume excluded), pool price (DexScreener pair).
   - **Liquidity:** pool reserve (DexScreener pair liquidity), pool 24h volume, buys and sells (DexScreener pair).
   - **Safety:** mint and freeze authority (RPC mint account, already read), top-10 and largest holder share (RPC `getTokenLargestAccounts` ÷ supply; token accounts, not owners).
   - Holder count, GT score, circulating supply and categories have no free independent source and are marked `unverified`.
3. Each independent value is stored as an observation with its own source (endpoint, retrieval time, digest), appended after the CoinGecko observations so existing evidence IDs keep their meaning.
4. Each specialist's section returns a `crossCheck` list: CoinGecko observation, independent observation, drift % (or percentage-point gap for shares), tolerance and flag `aligned` / `drift` / `conflict` / `unverified`.
5. The Researcher decides: a passed finding that cites a `conflict` figure is marked low confidence (not withheld); `drift` is medium; the brief shows a cross-check table; the Composer sees the flags.
6. A source that fails or times out gives `unverified`, never a guess, and never blocks or fails the brief. No new key, no spend.

## Preconditions and dependencies
Builds on the merged claim checker (#7) and on-chain authority read (#58). Touches the run orchestrator, the brief and the brief view. Live calls need hosts the cloud sandbox blocks, so live proof is a run on the Vercel preview.

**Target window (Sydney)** · before the 15 Dec submission (standing rule, 9 Dec).

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Independent cross-check of CoinGecko figures

  @SC-042-01
  Scenario: Figures that agree
    Given CoinGecko and Jupiter report JUP prices within 1%
    When the market section returns to the Researcher
    Then its cross-check lists price as aligned with the drift percentage

  @SC-042-02
  Scenario: Figure that conflicts
    Given an independent price 20% away from CoinGecko's
    When the brief is assembled
    Then the price cross-check is a conflict
    And every passed finding citing that price is marked low confidence but still shown

  @SC-042-03
  Scenario: Source unavailable
    Given Jupiter and DexScreener time out
    When the brief is assembled
    Then the affected figures are unverified, no value is guessed and the brief completes

  @SC-042-04
  Scenario: Existing checks unchanged
    Given the recorded briefs and the claim-checker tests
    When the cross-check is added
    Then every existing evidence ID, sentence audit and test result is unchanged

  @SC-042-05
  Scenario: No independent method
    Given holder count, which has no free independent source
    When the cross-check runs
    Then holder count is listed as unverified with the reason
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Sources per metric posted to the owner (10 Dec); this issue fixes the outcome.
- [ ] **Design** · `src/verify/` cross-checker modules per role, tolerances, payload shape, failure handling.
- [ ] **Build** · Map SC-042-01…05 to tests with recorded independent responses.
- [ ] **Review** · Full diff, negative paths (timeouts, nulls, zero supply, quote-side pools).
- [ ] **Deploy** · Vercel preview of the web app (no provider redeploy needed).
- [ ] **Verify** · One hosted JUP brief showing the cross-check table with live sources.

## Status
Readiness: Ready — owner ask 10 Dec; scenarios draft for human confirmation.

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)


---
_Generated by [Claude Code](https://claude.ai/code)_
