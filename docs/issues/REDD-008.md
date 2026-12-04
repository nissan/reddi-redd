# [REDD-008] Take a researcher from RAP Budget creation to a brief they can audit and close

[GitHub issue #9](https://github.com/nissan/reddi-redd/issues/9) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A visible handoff, quote and payment trail can make delegation understandable without a wallet prompt for every model call.

## User story
As a researcher or a calling agent, I want to use one existing RAP Budget for the entire diligence request so I can recover the unused balance.

## Use case · UC-008
Landing offers Start a DD Budget, existing key and faucet links. Reuse RAP /budget for wallet, amount, existing terms/email, four preselected devnet providers, signatures and one-time key. Default about 5 devnet USDC with minimum 1. Carry network context safely to the request. Show confirmed mapping, quote, progress, memos, receipts and /budget?b= close link. Every devnet screen distinguishes Solana mainnet data, devnet test settlement and free inference. The secondary agent API accepts the same mapped and confirmed request under equivalent limits.

## Preconditions and dependencies
#4, #5, #6, #7, #8

**Target window (Sydney)** · 9 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Take a researcher from RAP Budget creation to a brief they can audit and close

  @SC-008-01
  Scenario: Complete the human journey
    Given a judge opens a new or existing qualifying devnet Budget
    When they confirm the mapping and accept the quote
    Then they see live hiring followed by the package, balance, explorer links and the matching RAP close action

  @SC-008-02
  Scenario: Explain why a request cannot proceed
    Given a supplied Budget is below 1 USDC or is on the wrong network
    When the user starts the devnet flow
    Then the UI explains the block before hiring and shows no paid upgrade

  @SC-008-03
  Scenario: Delegate through the agent API
    Given a caller has a valid scoped Budget key
    When it confirms the same asset and quote and retrieves the result
    Then the response exposes the same receipt and evidence identifiers under the same caps
    And the key is absent from persisted plaintext, URLs, logs and captures
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Design against the existing RAP handoff; keep all new UI and integration changes in reddi-redd.
- [ ] **Build** · Deliver UC-008 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Click-through recording for new and returning users, redacted API transcript, keyboard-readable errors, and screenshots of mapping miss, insufficient Budget, budget-capped, partial, quota and flagged-cost states.

## Design review · 4 December 2026
Proposed flow: request → confirm mint/pool → inspect quote → delegate → inspect claim → inspect evidence/receipt → close in the original RAP app. Give every numeric claim a key-free source or public asset/pool citation, UTC observation time, unit and specific venue. On each receipt distinguish the signed call charge from a later payout and expose separate reservation and payout links. Display original lock, spend so far, unallocated, and reserved-but-unused amounts separately. Show known unreturned funds and the judge policy on close. A consumer can perform the same transitions with a server-held Budget session and consistent idempotency key. Never put a bearer Budget key in a URL or analytics. If RAP cannot prepare a Budget for the specific four payees, show which role is unavailable and link its registration status (#15/#16).

Use visible CoinGecko attribution for aggregate data and GeckoTerminal or approved on-chain attribution for DEX metrics wherever displayed. Keep optional read-only RPC evidence labelled as Solana; any source disagreement stays visible.

[RAP Budget contracts](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/docs/architecture/05-budget-lifecycle.md) · [Attribution guide](https://brand.coingecko.com/resources/attribution-guide)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)
