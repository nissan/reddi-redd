# [REDD-011] Record an authorised paid deep run with real, inspectable receipts

[GitHub issue #12](https://github.com/nissan/reddi-redd/issues/12) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A short recorded real run can demonstrate paid economics while keeping judging free of financial exposure.

## User story
As a judge, I want to inspect evidence of real paid settlement without funding a mainnet Budget myself.

## Use case · UC-011
Nissan explicitly approves a real USDC Budget, separate key, spend ceiling and wallets before a live run. Use the existing RAP UI or known listed provider IDs in an owner-opened Budget. Capture lock, quote, reservation before inference, signed call receipts, actual payout transactions, spend and balance. Self-serve mainnet UI is optional. Keep secrets out of overlays and logs.

## Preconditions and dependencies
#8, #10

**Target window (Sydney)** · After devnet is solid and before final video if authorised.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Record an authorised paid deep run with real, inspectable receipts

  @SC-011-01
  Scenario: Prove the paid run on camera
    Given owner approval, working reservations and separate capped mainnet credentials are recorded
    When the operator executes an authorised deep run
    Then the clip shows real reserve and settlement evidence, explorer links and actual cost plus markup

  @SC-011-02
  Scenario: Handle a missing approval or capability
    Given real spending is unauthorised or RAP cannot enforce prepaid service
    When the team prepares the video
    Then the paid run is marked outstanding, the judge path stays on devnet and fixture footage is never labelled live
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Prepare storyboard and capture checklist; wait for owner go-ahead before using real funds.
- [ ] **Build** · Deliver UC-011 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Redacted approval reference, network-qualified explorer links and receipts, reserve/charge reconciliation, timestamped clip and exact build. Explicitly record any outstanding mainnet claim.

## Design review · 4 December 2026
RAP's production baseline is verified at mainnet slot 477141373 (program release 83045ee); the two example paid providers belong to RAP. Record our own four registrations/admissions from #16 before collecting REDD-specific proof. Capture owner-approved Budget opening, reserve or raise per provider, model invocation only after admission, per-call signed accrual and, separately, post/close/refund and actual payout links. Judge-free vs judged payout timing follows the signed terms. Attach later payout evidence after the run if necessary; caption what stage the clip actually shows. The demo never substitutes an existing writing-service receipt for a REDD service. Record the upstream cost, paid amount, protocol fee and operator network expenses separately.

[First production Budget](https://github.com/nissan/reddi-agent-protocol/issues/1212#issuecomment-7401111847) · [Budget lifecycle](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/docs/architecture/05-budget-lifecycle.md) · [Production directory](https://app.agent-protocol.reddi.tech/api/listings)

## Status
Readiness: Needs owner — Prepare storyboard and capture checklist; wait for owner go-ahead before using real funds.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
