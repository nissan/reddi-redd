# [REDD-049] Show each brief's report version and refresh older ones to the latest

[GitHub issue #117](https://github.com/nissan/reddi-redd/issues/117) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. The home page gallery and run list link to briefs stored since 6 Dec. Each later change to the brief (readable brief #58, visuals #89, cross-check #99, control keys and post-quantum exposure #111, wider CoinGecko use #113) applies only to runs finished after it shipped, so most stored samples look older than what the app now produces, and a judge cannot tell. If every stored brief carries a report version, the listing shows it, an older brief says so with a button that starts a current run for the same token and links the two, and the sample set is re-run, then every sample a judge opens shows the current report.

**Cheapest test.** Open the home page and an older run (for example RENDER, 8 Dec). Baseline: no version anywhere, and the older run shows a Markdown-only brief with no visuals, cross-check or key exposure.

## User story
As a judge or researcher opening a stored brief, I want to see which report version it is and refresh an older one to the latest version, so I know whether I am looking at the current due diligence.

## Use case · UC-049
1. Owner asked (10 Dec 2026, 13:30 Sydney): past generated reports lack the visualisations newer ones have. Refresh the listings and redo them so the full sample set is the modern due-diligence report and formatting, running new on-chain transactions if needed. The report's version must show in the listing on the main page, so anyone clicking an older one knows it is older and has a button to refresh it to the latest version.
2. Each finished token brief stores `reportVersion` with the brief (in the existing `brief` jsonb, no migration). Runs stored before this have their version derived from what they hold: Markdown only = 1, readable brief = 2, visuals stored = 3, cross-check = 4, control keys and post-quantum exposure = 5. Each later report change that alters what a brief holds raises the current version by one with a one-line description.
3. The run list and the gallery on the home page show each brief's version (for example "v5, latest" or "v2, older version"). Tokenized-stock comparisons are a different report and show no brief version.
4. An older brief's page shows a notice under the header: which version it is, what the latest version adds, and a **Refresh to latest** button.
5. The button starts a new run for the same mint and mode, recording the older run's id with it. The new brief's page says which run it refreshed; the older page links to the newest current-version brief for the same token once one exists, instead of offering the button again.
6. **Guard against draining the demo budget:** a refresh is an ordinary run under the existing guards (one paid run at a time, daily cap of paid devnet runs). In addition, a refresh of a paid run is refused, with a link, when a current-version brief for that token already exists from the last 24 hours, so repeated presses or many visitors start at most one paid run per token per day. Synthetic runs refresh freely (no payment).
7. The gallery prefers current-version briefs: a pinned or newest run that is older than the current version is replaced by the newest current-version brief for the same token when one exists.
8. **Sample re-run** (owner approved new devnet runs in the same message): after the open report changes (#113 PR 115, #111 fixes PR 116) merge, re-run each token in the stored sample set from Nissan's MacBook against production, after posting the token list and estimated devnet USDC spend.

## Preconditions and dependencies
Builds on the stored runs (#9, #33), the gallery (#59) and every report change listed above. No migration, key or setting change. Live runs need the hosted app (the cloud sandbox cannot reach CoinGecko or RPC); they go through Nissan's MacBook. Spend is devnet test USDC only, about 0.002 to 0.0035 per run.

**Target window (Sydney)** · before the 15 Dec submission (standing rule, 9 Dec).

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Report versions and refresh to latest

  @SC-049-01
  Scenario: Listing shows each brief's version
    Given stored briefs from before and after the visuals, cross-check and key-exposure changes
    When the home page loads
    Then each token brief in the run list and gallery shows its report version
    And the newest version is marked latest

  @SC-049-02
  Scenario: Older brief offers a refresh
    Given a stored brief whose version is below the current version
    When its page is opened
    Then it says it is an older version and what the latest adds
    And it offers a Refresh to latest button

  @SC-049-03
  Scenario: Refresh starts a linked run
    Given an older synthetic brief
    When Refresh to latest is pressed
    Then a new run starts for the same mint and mode
    And the new brief records the older run it refreshed and stores the current version

  @SC-049-04
  Scenario: No second paid refresh for the same token
    Given a current-version paid brief for a token finished within 24 hours
    When a visitor presses Refresh to latest on an older paid brief for that token
    Then no run starts and the visitor is sent to the current brief

  @SC-049-05
  Scenario: Existing guards still apply
    Given a paid run in progress or today's paid cap used
    When Refresh to latest is pressed on an older paid brief
    Then the refresh is refused with the same message as any new run

  @SC-049-06
  Scenario: Sample set is current
    Given the sample re-run has finished
    When a judge opens any gallery brief
    Then it is the latest report version
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · This issue; token list and spend estimate posted to the owner before any run.
- [ ] **Design** · `src/reportVersion.ts` (pure, tested); version stored in `brief` jsonb; refresh via `POST /api/runs` with `refreshOf`.
- [ ] **Build** · Map SC-049-01…05 to tests; listing badges; older-version notice.
- [ ] **Review** · Full diff, negative paths (unknown refreshOf, stock comparison, failed run, cap reached).
- [ ] **Deploy** · Vercel production after the owner merges.
- [ ] **Verify** · Re-run the sample set from the MacBook; open the home page and each gallery brief.

## Status
Readiness: Ready. Owner asked on 10 Dec; the scenarios are drafts awaiting human confirmation.

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)


---
_Generated by [Claude Code](https://claude.ai/code)_
