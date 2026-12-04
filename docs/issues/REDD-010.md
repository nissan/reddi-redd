# [REDD-010] Let a judge reproduce the devnet run from a fresh checkout

[GitHub issue #11](https://github.com/nissan/reddi-redd/issues/11) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Reproducibility turns a video claim into a result a judge can inspect.

## User story
As a judge, I want one documented command to run a real devnet example so I can verify the entry independently.

## Use case · UC-010
Run npm run demo in a clean environment with a pre-funded devnet Budget, a sample project, server-side secret provisioning, and a sample config with placeholders. Never ship reusable Budget credentials. Fail before any spend for mainnet configuration. Document how judges receive scoped test access. Check the role catalogue again. Hosting is optional; the command remains the acceptance path. Depends on working scoped access and verified quota from the access ticket; pending optional Analyst enrichment alone does not block the demo.

## Preconditions and dependencies
#8, #9 Coordinate scoped credentials and effective quota with #3.

**Target window (Sydney)** · 10 Dec freeze; clean-room run 13 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Let a judge reproduce the devnet run from a fresh checkout

  @SC-010-01
  Scenario: Run from a clean checkout
    Given a fresh environment has the documented prerequisites and scoped test access
    When a judge runs npm run demo
    Then a real devnet package is produced and its explorer links, evidence and balance can be checked

  @SC-010-02
  Scenario: Reject mainnet configuration
    Given the demo is pointed at a mainnet endpoint or Budget
    When the judge starts the command
    Then it exits with a clear reason before any model call or payment

  @SC-010-03
  Scenario: Test the founding hypothesis
    Given a researcher or judge receives the task from the tracker
    When they try to trace one figure, one charge and the remaining balance
    Then the observer records assistance, errors, time and stated interest in another run separately from technical pass or fail
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Define clean-room prerequisites and the task card before feature freeze.
- [ ] **Build** · Deliver UC-010 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Fresh checkout SHA, exact setup and command, redacted transcript, screenshots or recording, test and CI links. Label a synthetic walkthrough if used; actual user observations remain pending until obtained.

## Design review · 4 December 2026
Run two evidence lanes: offline deterministic fixtures for reproducibility and a separate clean-room live run against a confirmed Solana mint using funded devnet test access. Record build/config hashes, mint/pool, retrieved-at, model/endpoint snapshot, applied controls, source and receipt references. Include at least one no-listed-ID or missing-safety-field example, plus an exhausted-quota replay. The fresh judge must trace a number and a charge without a private API key in the URL. Measure time and assistance; distinguish user evidence from an automated or synthetic replay.

Use the CoinGecko Docs MCP and Agent Skill for endpoint discovery at design time if useful. Make the runtime use the typed SDK/REST and captured IDs. Optional Solana getAccountInfo cross-check for mint/freeze authority uses mainnet read-only and records commitment and context slot. No runtime requirement for MCP, WebSockets, third-party risk scores, graph DB or extra paid services. An actual live call needs the Market registration milestone in #15 and the four complete roles for the final run.

[CoinGecko integration tools](https://docs.coingecko.com/ai-integration) · [Solana RPC](https://solana.com/docs/rpc/http/getaccountinfo) · [SDK](https://github.com/coingecko/coingecko-typescript)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
