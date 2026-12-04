# [REDD-009] Bound paid inference by a real mainnet reservation and a kill switch

[GitHub issue #10](https://github.com/nissan/reddi-redd/issues/10) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Paid diligence is operationally viable only when a bounded upstream charge fits funds already reserved from the real Budget.

## User story
As the service operator, I want funds reserved before inference so that an accepted paid call can cover its cost.

## Use case · UC-009
Use real RAP providers with separate mainnet wallets, payee IDs, Budget keys and OpenRouter key with hard monthly cap (proposed US$25, owner-set). Verify RAP reservation semantics. Bound worst-case upstream cost with pinned rates, model, input and max output including all billable components. Limit retry liability. Confirm sufficient remaining RAP reservation before each call, reserving or raising the provider slice as needed. Never rely on an estimated quote or a post-call cap alone to prevent loss. Stop before inference if the bound or reservation cannot be verified. Meter the accepted tariff against the reserved slice. Track unspent amounts until RAP returns them at close or payout, and reconcile anomalies. Mainnet catalogue candidates from the plan: deepseek/deepseek-v4.1-flash-1017 or mistralai/mistral-small-3.2-24b-instruct for specialists, qwen/qwen3.7-plus or deepseek/deepseek-v3.2 for composition. Higher-cost preview is optional. Refresh actual rate cards before quoting.

## Preconditions and dependencies
#4, #7

**Target window (Sydney)** · After devnet spike; design and fixture verification can proceed before funded run.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Bound paid inference by a real mainnet reservation and a kill switch

  @SC-009-01
  Scenario: Settle a bounded paid call
    Given a locked mainnet Budget and durable reservation cover the maximum permitted charge
    When an allowed paid model finishes within its bound
    Then the signed call accrual equals actual cost plus 30 percent rounded up to a micro-USDC under the proven tariff
    And the later post, payout and refund reconcile against the provider slice

  @SC-009-02
  Scenario: Refuse an uncovered call
    Given reservation fails or the maximum billable cost cannot fit the reserve
    When a specialist requests paid inference
    Then the OpenRouter invocation count and settled amount are zero

  @SC-009-03
  Scenario: Pause immediately
    Given the kill switch is active or the separate paid key hits its hard cap
    When a new paid request or fallback reaches dispatch
    Then the service reports paid service paused and starts no new inference

  @SC-009-04
  Scenario: Reconcile an unexpected provider bill
    Given reported cost exceeds the reservation despite the pre-call bound
    When settlement is attempted
    Then collection is capped, the discrepancy is recorded and further paid dispatch pauses for review
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Verify RAP reserve and release semantics. If unavailable use only a demonstrably supported prepaid path, otherwise record the mainnet blocker.
- [ ] **Build** · Deliver UC-009 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Sandbox or deterministic evidence for reserve-before-dispatch ordering, duplicate retries, expiry, isolation, exhausted key and kill switch. Identify actual RAP support. Label fixture evidence clearly; live evidence belongs to the recording outcome.

## Design review · 4 December 2026
RAP confirms a provider-specific reservation slice, which may cover multiple calls. Under the provider's durable admission lease, check confirmed slice minus accrued charges and all pending liabilities >= this call's worst-case quoted charge. Obtain a raise before dispatch if needed. Recheck paid kill switch and key cap immediately before upstream invocation. The bearer Budget key belongs to the consumer; the provider owns its own signer and pays reserve/rent/transaction overhead separately. Validate receipt sequence/hash and total on recovery; final post and on-chain payout follow the actual judge/no-judge terms. No separate chain transfer per model call.

The stock kit has fixed token tariffs. #14 must demonstrate actual cost × 1.30 is collectable under the declared ADL, including reasoning, cache rate and rounding. A discount hook cannot raise a metered charge. Use endpoint-level price/capability constraints and an absolute output cap. If all billable dimensions, fee and upstream bound do not fit, decline or requote before inference. Keep paid inference off until the actual tariff, four admitted payees (#16), fee ceiling, separate key and owner funding are recorded. Unit-test no dispatch on unconfirmed reserve, expired Budget, stale model/price, used-up slice or kill switch.

[RAP provider admission](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts) · [Mainnet lifecycle evidence](https://github.com/nissan/reddi-agent-protocol/issues/1212#issuecomment-7401111847) · [OpenRouter provider selection](https://openrouter.ai/docs/guides/routing/provider-selection)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
