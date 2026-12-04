# [REDD-013] Define four ADL contracts and prove RAP can represent the quoted tariffs

[GitHub issue #14](https://github.com/nissan/reddi-redd/issues/14) · Generated from the versioned issue readback.

## Founding hypothesis
H1 in #1 requires buyers to see what each provider can do, what it can charge and which key stands behind its signed response.

## User story
As a Budget holder, I want four distinct providers with inspectable, reproducible terms so that the work and price I authorise match what I receive.

## Use case · UC-013
A builder generates a devnet and mainnet profile for each role and validates it against the pinned RAP kit before any provider is registered. Start with Market and a sub-floor call. Share the contract with #4, #7, #8 and #10.

| Proposed Budget provider ID | Input restricted to | Output and refusal boundary | Devnet / mainnet candidate |
|---|---|---|---|
| `redd-market` | Confirmed mint, mapped coin ID if available, price series with units and source IDs | USD observation, time window, price/volume claims and references. Missing market cap stays unknown. | Nemotron Super VL free / DeepSeek Flash, low |
| `redd-liquidity` | Confirmed mint, verified pool sides, reserves, turnover and timestamps | Pool-specific depth observations and concentration of **observed** liquidity. No execution or guaranteed slippage quote. | Same specialist candidates, low |
| `redd-safety` | Token-info fields, holder aggregates and optional independently labelled authority check | Observed risks and unknowns with evidence IDs. Abstain on unsupported or conflicting authority/holder data. | Same specialist candidates, low by default, medium for conflicting evidence |
| `redd-composer` | Validated specialist claims, evidence IDs, coverage and verified receipt references | Cited brief, gaps, charges by provider. No new market facts, tools, trades or sub-hiring. | Nemotron Ultra free / Qwen3.7 Plus, medium |

These IDs are proposed relay aliases, distinct from payee wallets, registry accounts and upstream model IDs. The orchestrator acts as the Budget consumer and performs deterministic admission, confirmation and arithmetic. It is outside the set of four paid providers. No model receives the Budget key.

One provider config per role and chain (eight profiles). Each binds the network/USDC mint, unique public payee, HTTPS base URL, declared model and capability/description, defensible input/output rate, max tokens and derived maxPerCall, enabled Budget terms, minReservation and acceptedJudges. Generate ADL v0.3 from the same configuration used to serve the endpoint and register the listing. Include native fee and receipt terms. Keep role-specific input/output constraints in the role contract referenced by its tests and listing description; use only schema-supported ADL fields. No fabricated wallet, placeholder live endpoint or fallback model advertised as the default. A signed receipt names the model the provider declares; preserve actual upstream model ID separately. A fallback with changed published terms requires coherent re-listing or omission.

### Pricing decision before registration
The inspected kit (repo package 0.5.0) declares fixed per-million input/output rates. Its Budget handler computes `fullCost` from these rates; the optional `budgetCallPricing` hook accepts only a reduction from the allowed cost. A 0.001 USDC floor on tiny calls and a variable OpenRouter cost × 1.30 cannot be assumed expressible. Prove each required tariff end to end using truthful usage, rates, a hard advertised maximum, actual settlement and the stock verifier. Test tiny/large calls, reasoning tokens, rate changes and discounts. If a tariff is unrepresentable, show the counterexample, keep that rail blocked and present an explicit choice: retain the product rule with a compatible implementation inside REDD, or obtain owner approval for a published fixed per-token tariff. Never pad tokens, silently alter prices, or patch RAP as part of this ticket. The 30% markup alone does not prove operator profitability after protocol fee and SOL overhead.

**Source-derived counterexample.** At the plan’s devnet rates of 0.05/0.10 USDC per million input/output, 100 input + 100 output gives 15 micro-USDC under the kit’s ceil-to-micro formula. The proposed minimum is 1000 micro-USDC. The Budget handler rejects a hook returning more than fullCost, so this hook cannot implement the minimum at those published rates. The reserve size does not change that result. This is a calculation and source review; a full quote/receipt/payout fixture remains due. Treat the product minimum as unresolved before issuing a real quote. [Token cost arithmetic](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/x402-solana/src/metered.ts) · [Hook guard](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)

## Draft Gherkin
```gherkin
Feature: Discover truthful provider terms
  Scenario Outline: A proposed role can be admitted
    Given a <role> configuration pinned to one network with real public bindings in the release candidate
    When its generated ADL passes Level 3 and the listing is compared to the hosted document
    Then the wallet, mint, judge policy, endpoint, rates and declared model agree
    And the scope test rejects inputs belonging to a different role
    Examples:
      | role      |
      | Market    |
      | Liquidity |
      | Safety    |
      | Composer  |

  Scenario: An advertised tariff cannot be enforced
    Given a tiny call whose published per-token cost is below the proposed minimum
    When the compatibility fixture compares quote, receipt delta and amount posted
    Then any disagreement blocks registration under those terms and records both amounts
```

## Plan → Design → Build → Review → Deploy → Verify
Plan #2 and inspect #7 alongside this issue. Design the matrix above. Build environment-bound configs and fixtures in REDD. Self-review the final SHA. Stage in the authorised environment, then attach sanitised generated ADLs, level-3 and parity output, tariff counterexample or passing vectors, and package version. No runtime proof is claimed by this design.

## Status
Readiness: Draft — role scope is proposed. Real endpoints/payees and tariff proof are outstanding. For the first devnet hire, complete the Market row first; the other roles can follow.

[Provider kit](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/README.md) · [ADL generator](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/adl.ts) · [Budget directory parity check](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/scripts/check-budget-providers-adl.mjs) · [Metering implementation](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)
