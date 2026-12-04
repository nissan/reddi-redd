# [REDD-006] Show a feasible plan and the price before specialists start

[GitHub issue #7](https://github.com/nissan/reddi-redd/issues/7) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A quote that reconciles to the receipts lets the user understand both the investigation depth and its cost.

## User story
As a Budget holder, I want a quote for the work my balance, provider caps and quotas allow so I can accept a feasible depth.

## Use case · UC-006
Use scope, network, balance, remaining per-provider allowance and available calls to select light, standard, deep, budget-capped or quota-capped work. Allow at most four listed providers and 50% of the Budget per provider. Price CoinGecko at $0 during the hackathon. Devnet rounds up max(raw cost × 1.30, input/1M × $0.05 + output/1M × $0.10, 0.001 USDC) to a micro-USDC. Mainnet quotes from current published rates and bounded token use × 1.30. No BYOK. Track source and rounding once per charge.

## Preconditions and dependencies
#2

**Target window (Sydney)** · Design 5–6 Dec; harden by 10 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Show a feasible plan and the price before specialists start

  @SC-006-01
  Scenario: Quote a light package on devnet
    Given four planned free calls each fall below the minimum floor
    When the user requests a light quote
    Then the four amounts sum to 0.004000 USDC and the CoinGecko line is zero

  @SC-006-02
  Scenario: Apply token floor and rounding
    Given a free call uses 20001 input tokens and 10000 output tokens at zero raw cost
    When the final charge is computed
    Then the receipt shows free-tier floor applied and 0.002001 USDC

  @SC-006-03
  Scenario: Reduce scope before spending
    Given the requested deep plan exceeds remaining balance, a provider cap or available quota
    When the planner evaluates feasible work
    Then it shows a smaller plan and limiting reason or an insufficient Budget or quota reached state with zero dispatch

  @SC-006-04
  Scenario: Identify the cost source
    Given usage.cost is absent on a paid response
    When the service reconciles cost
    Then it checks generation total_cost and then published prices times tokens with an explicitly flagged estimate
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Publish examples of inputs, reservations, expected per-call charges and total before implementing the calculator.
- [ ] **Build** · Deliver UC-006 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Table-driven scenarios, micro-USDC boundaries, zero versus missing cost, one provider at 50%, negative balances and quote/receipt reconciliation fixtures for both networks.

## Design review · 4 December 2026
Implement calculations and planning envelopes in deterministic integer/decimal code. Depth controls evidence breadth first: light uses current pool/market/info; standard adds a bounded candle or history series; deep adds entitled holder detail and reconciliation of conflicting evidence. Four paid provider roles maximum; extra lookups do not create more payees. Reuse the evidence across roles. Draft both an expected quote and an enforceable maximum; reserve against the latter on mainnet. Count input, billable reasoning and visible output under the chosen endpoint's actual rate tiers, with a bounded hard output limit. Reject unpriced extras. Record rate timestamp, provider, ceiling and actual upstream cost source. Never apply markup twice.

Price feasibility is conditional on #14. Test a small free fixture (e.g. 100 tokens in, 100 out: token floor $0.000015 vs intended 0.001 USDC minimum); show what RAP will actually meter. Also test cached/discounted paid tokens and changed tariffs, reference the provider’s accepted price before quoting. Separate signed charges, reserved-but-unused amounts, payout, protocol fee and SOL overhead. Calculate provider net including fees before claiming positive margin.

[RAP fixed-token metering](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts) · [Model endpoint rate cards](https://openrouter.ai/docs/api/api-reference/endpoints/list-endpoints) · [Reasoning accounting](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
