# [REDD-000] Deliver and verify the Reddi-REDD hackathon entry

[GitHub issue #1](https://github.com/nissan/reddi-redd/issues/1) · Generated from the versioned issue readback.

## Founding hypothesis · H1
Solana researchers and the agents working for them will choose a due-diligence brief bought from one delegated, capped USDC Budget if they can trace each market figure to CoinGecko and reconcile each specialist charge to a signed RAP receipt.

**Cheapest test.** Give a researcher or judge a named project and a pre-funded devnet Budget. Ask them to confirm the asset, obtain a brief, trace one figure, reconcile one payment and identify the unspent balance without help. Record where they stop and whether they would use this for a second project. A clean run proves the workflow. Preference, repeat use and willingness to pay require direct user evidence. Baseline unknown.

## User story
As a Solana researcher, I want to delegate one limited Budget and audit the result so I can decide whether the project warrants more investigation.

## Use case · UC-000
A researcher opens or brings a RAP Budget, confirms the Solana asset, accepts a quote, watches Market, Liquidity and Safety specialists and a composer work, inspects the package and returns to RAP to close the Budget. An agent can use the same contract. A judge reproduces devnet locally. A separately authorised mainnet recording demonstrates paid settlement.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Verifiable delegated due diligence
  Scenario: A judge audits a devnet package
    Given a fresh checkout and a pre-funded devnet Budget
    When the judge runs the documented demo and confirms the asset
    Then every reported market figure resolves to its evidence pack
    And each metered call has a verifiable signed receipt and its USDC charge reconciles
    And the judge can find the remaining balance and close the Budget in RAP

  Scenario: The recorded paid run is unavailable
    Given the owner has not authorised a real mainnet run
    When a judge follows the README
    Then the devnet journey remains reproducible with test funds and free models
    And the release record marks mainnet evidence outstanding
```

## Delivery window and decision boundaries
All dates are Sydney AEDT, December 2026. Plan estimates 18–25 hours. Dec 5 first devnet receipt spike, Dec 6 mapping, Dec 7 first specialist, Dec 8 complete team, Dec 9 UI, Dec 10 hardening and feature freeze. Dec 11–12 capture and buffer, Dec 13 clean-room run, Dec 14 video, Tue Dec 15 target submission. Notion cutoff Wed Dec 16 at 10:59 am. Analyst form due Sun Dec 13 at 10:59 am. Owner uses the existing Earn account. Suggested OpenRouter credit purchase is an owner action.

Devnet is the judge experience. Keep existing RAP `/budget` and protocol intact. Optional hosted demo, self-serve mainnet UI, Analyst-only enrichment, saved history, fourth specialist and higher-cost optional composer stay outside the critical path. Perps and Eternal are separate projects. Real funds, credential setup, visibility changes, release and external posts retain their owner gates.

## Delivery order
Start with #2 (builder setup) and #3 (owner access) in parallel. Aim for the first real devnet receipt in #4. Once the repo has a delivery home, mapping #5, quota enforcement #6 and quoting #7 can progress independently. They converge in #8 (full package), then #9 (judge UI and agent API), #11 (clean-room reproduction) and #13 (submission).

The funded path branches from the receipt and quote work into #10 (reservation and paid controls), then #12 (owner-authorised recording). Close #1 with a public, reproducible submission and an explicit disposition for every checkbox. A skipped paid clip keeps the full product scope partial. Record what a real researcher could verify and whether they would use the service again separately from passing tests.

- [ ] #2 · Give the first builder a reproducible starting point (5 Dec).
- [ ] #3 · Establish the judge’s API access and real free-call allowance (5 Dec; form cutoff 13 Dec, 10:59 am AEDT).
- [ ] #4 · Prove one delegated devnet call produces a verifiable floor-priced receipt (5 Dec spike; 7 Dec live Market memo).
- [ ] #5 · Let a researcher confirm which Solana asset the brief covers (6 Dec).
- [ ] #6 · Protect judge capacity and return useful partial work at quota (5 Dec denial spike; harden by 10 Dec).
- [ ] #7 · Show a feasible plan and the price before specialists start (Design 5–6 Dec; harden by 10 Dec).
- [ ] #8 · Hire Market, Liquidity and Safety specialists and audit the composed brief (7–8 Dec).
- [ ] #9 · Take a researcher from RAP Budget creation to a brief they can audit and close (9 Dec).
- [ ] #10 · Bound paid inference by a real mainnet reservation and a kill switch (After devnet spike; design and fixture verification can proceed before funded run).
- [ ] #11 · Let a judge reproduce the devnet run from a fresh checkout (10 Dec freeze; clean-room run 13 Dec).
- [ ] #12 · Record an authorised paid deep run with real, inspectable receipts (After devnet is solid and before final video if authorised).
- [ ] #13 · Publish a judge-accessible entry and verify submission (Prepare 11–14 Dec; target Tue 15 Dec).

## Plan → Design → Build → Review → Deploy → Verify
Plan against these outcomes and their dependencies. Confirm draft scenarios with the owner and design the spike before building. Review the builder’s final change and negative tests. Record the candidate SHA and authorised environment at deployment. Verify each scenario against that candidate and attach evidence. For release, link the clean-room transcript, public repo, demo video, any mainnet receipts, and actual submission confirmation.

## Design review · 4 December 2026
The design baseline is #5 (CoinGecko endpoint and evidence contract), #8 (model roles, reasoning and evaluation), #14 (ADL and tariff parity), #15 (devnet registration) and #16 (mainnet activation). Start #2 and #3 in parallel. Next prove the Market contract in #14, its devnet registration milestone in #15, and a real metered call in #4. Complete the remaining roles before #8/#9 integration. #10 and #16 precede the authorised mainnet clip #12. Track each role × network separately. All design proposals await runtime proof; keep the actual acceptance and release gates on their own tickets.

- [ ] #14 · Four ADLs and a representable tariff.
- [ ] #15 · Four discoverable, Budget-eligible devnet providers.
- [ ] #16 · Separately approved mainnet registrations and Budget admission.

On 4 Dec the RAP deployment evidence records an actual mainnet 5 USDC Budget; its two paid providers were Humaniser and Writing Style. Both live directories were read: seven entries on devnet, nine on mainnet, no REDD entries. Registration and publication of the ADL do not automatically enable Budget routing. The strongest unresolved design question is the proposed per-call floor and variable-cost markup against the current per-token ADL and metering implementation. Put that spike ahead of four-provider deployment. For development use standard reasoning for SDK/UI work, higher reasoning for pricing, concurrent admission, receipt verification and cross-network custody; preserve the repository's builder/self-review contract. Product inference tiers are specified separately in #8.

[Verified mainnet lifecycle](https://github.com/nissan/reddi-agent-protocol/issues/1212#issuecomment-7401111847) · [Devnet directory](https://devnet.agent-protocol.reddi.tech/api/listings) · [Mainnet directory](https://app.agent-protocol.reddi.tech/api/listings) · [RAP provider implementation](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)

## Judging-fit scope · proposed 6 Dec
From the [judging-fit review](https://claude.ai/artifact/4kRxegpt8KMAK7hc29qNFH): raise the criteria rated below "slightly differentiated". Pitch leads with receipts and tokenized-stock wrapper safety; the after-hours drift story belongs to the reddi-afterhours entry.

- [ ] #42 · Audit a brief sentence by sentence: evidence, claim check and verified charge (after #9; 8–10 Dec).
- [ ] #40 · Verify a recorded paid run's receipts and charges with no keys or funds (7–9 Dec).
- [ ] #41 · Sell the wrapper brief to other agents over x402 with its unit cost (devnet; mainnet needs owner limits; 8–10 Dec).

## Status
Readiness: Draft — outcome contracts filed for planning. Scenario confirmation and runtime evidence are pending.

[Notion build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Workbench delivery contract](https://github.com/nissan/reddi-workbench/blob/main/AGENTS.md) · [Track and submission requirements](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/)


---
_Generated by [Claude Code](https://claude.ai/code)_
