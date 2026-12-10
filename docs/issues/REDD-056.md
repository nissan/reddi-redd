# [REDD-056] Keep the Budget open after the brief so Go deeper can pay each specialist until Finalise

[GitHub issue #144](https://github.com/nissan/reddi-redd/issues/144) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Go deeper (#136) can only replay what a run stored, because the run closes its RAP Budget as soon as the first brief is written. The specialists had more to say than the brief keeps. If the Budget stays open until the reader presses Finalise, each Go deeper can be a real paid follow-up call to that specialist, receipted against the same Budget, and the reader decides when the brief is done. That shows the budget flow doing useful work instead of being a one-shot payment.

## User story
As a reader of a live brief, I want to ask each specialist to go deeper, paid from the Budget I already opened, until I press Finalise, so I get the specialist's fuller answer and the unspent money comes back when I'm done.

## Use case · UC-056
1. Owner asked (10 Dec 2026, 15:46 Sydney): "So the flow should be if we cant make new calls to the specialists without paying, that we dont release the budget right away once we generate the first cut of the due diligence brief, we keep it open until the user says finalise it, that allows them to keep making the follow up calls to each of the specialists agents for the go deeper bits until they are happy and say to finalise the brief and close the budget. This also allows them to create a new budget to go deeper with if they are accessing a saved report. For our sample reports, we go deeper for all areas so the user doesn't have to create a budget here to get deeper answers"
2. A paid live run writes the first brief and leaves its Budget open. The run page shows "Budget open", the amount left, the time until it closes by itself, and a Finalise button.
3. While the Budget is open, Go deeper on a section shows the cost of one follow-up call first (from the provider's published price, about 0.0003 to 0.0005 devnet USDC). On confirm it makes one paid call to that specialist with the run's evidence pack and the specialist's first answer, and asks it to go deeper. The reply is checked like any specialist reply (receipt v2 naming the Budget, claim checker) and rendered as A2UI. It is stored on the run as a follow-up, so it survives a reload.
4. Finalise closes the Budget (payer-signed close). Unreserved funds return now, the rest after the dispute window. The run shows the total charged including follow-ups. After Finalise, Go deeper shows stored follow-ups and the free stored-run view (#136).
5. A Budget nobody finalises is closed by the server after 60 minutes of no follow-up calls (sweep on each request, like expireStale, plus a scheduled sweep). The on-chain open window (at least 18,000 slots, about 2 hours) is the hard stop. Auto-close is recorded on the run as "closed automatically".
6. A saved report (any finished run whose Budget is closed) offers "Open a budget to go deeper". It opens a new Budget for the same four providers with the same guards, then works as in items 3 to 5. Follow-ups belong to that saved run.
7. Sample reports carry pre-run deeper answers for every section, so visitors never need a Budget. They are added to the v6 sample runs through the saved-report path (item 6) after the v6 re-run, not by a third full re-run. Follow-ups are stored alongside the brief, not inside it, so the brief's report version (#117) does not change; Go deeper marks them with the date and Budget they came from.
8. Guards stay as they are: REDD_MAX_BUDGET_USDC caps each Budget's total; the daily cap (REDD_DAILY_RUN_CAP) counts Budgets opened, not follow-up calls; at most one paid call is in flight at a time; a follow-up is refused if the Budget can't cover it. Devnet only.
9. The spender key is never stored or logged. It is derived on the server from the payer key and the Budget nonce, so a later request can sign follow-up calls without keeping a secret in the database. Call sequence numbers per provider are stored on the run.

Not in scope: mainnet Budgets, follow-ups on recorded fixtures, free-text questions to specialists (Go deeper presets only).

## Preconditions and dependencies
Follows #136 (Go deeper buttons, PR 137). Needs: the provider endpoints to accept a second call per Budget within the reservation (to verify on devnet first), a provider prompt mode for the deeper preset (providers need a redeploy, owner action), and the owner's go for the sample re-run spend.

**Target window (Sydney)** · 11–13 Dec, before the demo videos.

Readiness: Draft. Owner asked on 10 Dec; plan and scenarios await owner confirmation of the auto-close time and the sample re-run order.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Keep the Budget open for paid Go deeper until Finalise

  @SC-056-01
  Scenario: Budget stays open after the first brief
    Given a paid live run on devnet
    When the brief is written
    Then the Budget is still open and the page shows the amount left, the auto-close time and Finalise

  @SC-056-02
  Scenario: Paid follow-up shows the cost first
    Given an open Budget
    When the reader presses Go deeper on Liquidity
    Then the cost of one call is shown before anything is paid
    And on confirm one receipted call is made to the Liquidity provider against the same Budget

  @SC-056-03
  Scenario: Finalise closes the Budget
    Given an open Budget with follow-ups
    When the reader presses Finalise
    Then the Budget is closed on devnet and the charged total includes the follow-ups

  @SC-056-04
  Scenario: Unfinalised Budget closes itself
    Given an open Budget with no follow-up for 60 minutes
    When the sweep runs
    Then the Budget is closed and the run says it closed automatically

  @SC-056-05
  Scenario: Saved report opens a new Budget
    Given a finished run whose Budget is closed
    When the reader chooses to open a budget to go deeper
    Then a new Budget opens under the same guards and follow-ups attach to that run

  @SC-056-06
  Scenario: Samples need no Budget
    Given a sample report at the new report version
    When a visitor presses Go deeper on any section
    Then the stored deeper answer shows and nothing is paid

  @SC-056-07
  Scenario: Guards hold
    Given the daily cap is reached or the Budget can't cover a call
    When a reader asks for a Budget or a follow-up
    Then it is refused with the reason and nothing is paid
```

## Proof
Devnet: one live run left open, two follow-ups with verified receipts naming the Budget, Finalise close signature, and one auto-closed Budget, each with explorer links. Preview screenshots of the open-Budget bar and the cost confirm. Unit tests for the sweep, guards and key derivation.


---
_Generated by [Claude Code](https://claude.ai/code)_
