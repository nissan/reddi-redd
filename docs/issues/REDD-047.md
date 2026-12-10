# [REDD-047] Use more of CoinGecko per specialist, and check our own figures with it

[GitHub issue #113](https://github.com/nissan/reddi-redd/issues/113) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. The specialists cite CoinGecko for every figure, but Reddi-REDD calls 11 of the 96 endpoints our Analyst plan allows. It also reads only part of some responses it already downloads: token info carries `is_honeypot`, the developer's holding share, GT score details and holder bands that the Safety pack ignores. Several figures are computed by us (summed pool reserves, circulating share, the deepest pool's price) with no CoinGecko figure beside them. If each specialist reads the CoinGecko data that bears on its question, and every figure we compute gets a CoinGecko check graded by the #99 drift and confidence rules, briefs get more signal and more confidence for about eleven extra calls per run (all cached once per run).

**Cheapest test.** Replay the recorded ACME brief with the new fixtures. Baseline: Safety has 5 observations, Liquidity has no trader count and no LP-removal signal, and our reserve sum has no check.

## User story
As a researcher reading a brief, I want each specialist to use everything CoinGecko offers on its question, and anything we compute ourselves to be checked against CoinGecko, so that the brief is fuller and I know how far to trust it.

## Use case · UC-047
1. Owner asked (10 Dec 2026, about 13:00 Sydney): review the CoinGecko API docs, keep a clear index of everything available, and check that the Researcher and every specialist use as much of it as possible. Where an agent does a manual step, keep it and use CoinGecko alongside as the verification and confidence factor we already have.
2. `docs/COINGECKO-API.md` indexes every endpoint (101 on 10 Dec), with its plan tier and whether we use it, plan to, or don't (and why).
3. **Safety** also reads, from the token info it already fetches: `is_honeypot`, `developer_holding_percentage`, `gt_score_details.*`, holder bands `11_20` and `21_40`, `gt_verified`, and `launchpad_details`. It adds `holders_chart` (7-day holder count change) and `supply_breakdown` (non-circulating share and labelled wallets) when the coin has one.
4. **Liquidity** adds `pools/multi` `transactions.h24.unique_traders` for the sampled pools, and `liquidity_events` for the deepest pool (removals over a USD floor in the window).
5. **Market** adds the token-level on-chain figures (`price_usd`, `fdv_usd`, `market_cap_usd`, `total_reserve_in_usd`, `volume_usd.h24`), plus a 30-day trend: `market_chart` for listed coins, token `ohlcv` otherwise.
6. **CoinGecko as a check on our own figures** (graded like #99: aligned, drift, conflict or unverified): our summed reserve vs `total_reserve_in_usd`, our circulating share vs `supply_breakdown`, and the deepest-pool price vs the token's aggregate price. The checks we already run (authorities, supply, top 10, per-share price) stay as they are.
7. New observations are appended after the existing ones, so recorded evidence IDs keep their meaning. A failed, denied or empty call gives `missing` or `unverified`, never a guess, and never fails a brief.
8. Owner picked High and Medium (decision card, 10 Dec 13:08 Sydney), so these are built too: **Liquidity** reads token `trades` (share of sampled volume flagged `is_anomalous`) and `top_traders` (top realised profit, how many still hold). **Market** reads `/coins/{id}/tickers` (venues, busiest venue's share and spread, stale or anomalous tickers), `/insights` titles (sanitised) and the `/global` fear and greed index. The **equity pack** reads `/rwas/{id}/tickers` and `/rwas/issuers/{id}`. The **holdings check** compares CoinGecko's wallet `balances` with the RPC read. The **honeypot flag** triggers the deep Safety pass and raises a holding's risk.
9. Specialist prompts for Market and Liquidity name the new metrics. The Safety prompt line waits for PR 112 (#111), which edits the same line. Planner input-token estimates are raised to match the larger packs.

## Preconditions and dependencies
Builds on the merged cross-check (#99) and the claim checker (#7). Must not conflict with #111 (PR 112 owns `src/verify/keys.ts`, `src/verify/pq.ts`, `src/verify/sources.ts`, `src/run.ts`, `src/brief.ts`). Live calls need hosts that the cloud sandbox blocks, so the live proof is a production run or a run through Remote Control on the owner's Mac. Specialist prompts may need a line for the new metrics, which means a provider redeploy on merge.

**Target window (Sydney)** · before the 15 Dec submission (standing rule, 9 Dec).

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Use more of CoinGecko and check our own figures with it

  @SC-047-01
  Scenario: Index of the API
    Given the CoinGecko docs and changelog as of 10 Dec 2026
    When I open docs/COINGECKO-API.md
    Then every endpoint is listed with its plan tier and our use or the reason we don't use it

  @SC-047-02
  Scenario: Safety reads the whole token info response
    Given token info reports is_honeypot, a developer holding share and GT score details
    When the Safety pack is built
    Then each appears as a cited observation, with no extra CoinGecko call

  @SC-047-03
  Scenario: New Analyst endpoints
    Given holders_chart, supply_breakdown, liquidity_events and pools/multi respond
    When the packs are built
    Then the holder trend, non-circulating share, large LP removals and unique traders are cited observations

  @SC-047-04
  Scenario: CoinGecko checks our sum
    Given our summed reserve differs from CoinGecko's total_reserve_in_usd by more than the tolerance
    When the cross-check runs
    Then the sum is flagged drift or conflict and findings that cite it lose confidence but stay visible

  @SC-047-05
  Scenario: Endpoint unavailable
    Given supply_breakdown returns 404 or the plan denies liquidity_events
    When the packs are built
    Then those observations are missing with the reason and the brief completes

  @SC-047-06
  Scenario: Existing evidence unchanged
    Given the recorded briefs and existing tests
    When the new observations are added
    Then every existing evidence ID, sentence audit and test result is unchanged
```

## Plan → Design → Build → Review → Deploy → Verify
- [x] **Plan** · Gap table posted to the owner (10 Dec); index drafted.
- [ ] **Design** · Client methods, pack additions, CoinGecko-as-check entries in `src/verify/crosscheck.ts`, fixtures.
- [ ] **Build** · Map SC-047-01…06 to tests with recorded responses.
- [ ] **Review** · Full diff, negative paths (404, 401/403, empty arrays, null fields, quote-side pools).
- [ ] **Deploy** · Merge, then web app (and providers if prompts change) on Vercel.
- [ ] **Verify** · One production JUP brief showing the new observations and checks.

## Status
Readiness: Ready. Owner ask 10 Dec. Scope: High and Medium (owner's pick on the decision card, 10 Dec).

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)


---
_Generated by [Claude Code](https://claude.ai/code)_
