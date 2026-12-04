# [REDD-003] Prove one delegated devnet call produces a verifiable floor-priced receipt

[GitHub issue #4](https://github.com/nissan/reddi-redd/issues/4) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A single real devnet hire is the cheapest technical test of delegated diligence.

## User story
As a researcher, I want the first Market call to use my delegated test Budget and return a signed receipt so I can check the payment before trusting a whole package.

## Use case · UC-003
Use a pre-funded devnet USDC Budget, an allowed devnet provider, a small CoinGecko evidence fixture or live snapshot labelled as such, and a free specialist model. Check the current model catalogue on day one and before demo. Use the Notion role table for defaults and fallbacks. Bind requests to their actual network and provider identity before dispatch. Start with the Market role and expose the receipt and explorer link. Devnet table snapshot: specialists nvidia/nemotron-3.5-super-vl:free → google/gemma-4-31b-it:free; composer nvidia/nemotron-3-ultra-550b-a55b:free → baidu/ernie-5.5-flash-preview:free; last resort openrouter/free. Reject any routing variant that cannot guarantee zero upstream model pricing.

## Preconditions and dependencies
#2

**Target window (Sydney)** · 5 Dec spike; 7 Dec live Market memo.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Prove one delegated devnet call produces a verifiable floor-priced receipt

  @SC-003-01
  Scenario: Reconcile the first call
    Given a valid devnet Budget is locked for at least 1 USDC and a free model is available
    When the Market provider returns a memo
    Then a signed reddi.receipt.v2 verifies against this call and payee
    And its verified charge record shows declared and served models, usage, upstream cost, applicable pricing rule, USD and six-decimal USDC

  @SC-003-02
  Scenario: Reject a paid model on devnet
    Given a devnet request specifies a paid model or mismatched provider network
    When the orchestrator validates the request
    Then the request stops before settlement or inference and provider invocation count is zero

  @SC-003-03
  Scenario: Reject inconsistent payment evidence
    Given a receipt has a different payee, amount, network or invalid signature
    When the package verifies payment
    Then the call is marked unverified and excluded from verified totals
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Design the smallest Budget → Market → receipt flow and check availability of test funds and a free key.
- [ ] **Build** · Deliver UC-003 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Real devnet transaction and redacted receipt, independent verification output, model catalogue snapshot, a zero-dispatch negative test and a diagram of Budget, provider and model boundaries. Record what RAP actually supports.

## Design review · 4 December 2026
First runnable slice uses the Market row of #14 and #15. Address the RAP relay with its Budget alias at POST /api/budget/v1/chat/completions. The provider advertises a specific upstream model. Verify the signed Budget/session receipt using the official verifier and network-bound payee, mint, Budget address + createdSlot, reservation, sequence and previous receipt hash. Derive one charge from consecutive cumulative-cost values within the same chain. Link reserve evidence immediately and payout evidence only once available. Return a separate reconciliation record for upstream raw cost/floor/markup and bind it to the response hash or a verifiable provider signature; do not add unsigned claims to the native receipt as if RAP signed them.

Proposed specialist: nvidia/nemotron-3.5-super-vl:free at low or explicitly disabled thinking if supported and fixture-qualified. Disallow paid retries; a fallback must still match the provider's advertised terms and report the actual selected model. If it cannot, stop with a partial result. Verify schema locally after inference. No spend during design.

[Receipt schema](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/agent-protocol/src/receipt-v2.ts) · [Budget lifecycle](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/docs/architecture/05-budget-lifecycle.md) · [Free specialist endpoints](https://openrouter.ai/api/v1/models/nvidia/nemotron-3.5-super-vl:free/endpoints)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
