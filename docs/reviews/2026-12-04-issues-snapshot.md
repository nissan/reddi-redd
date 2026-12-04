# Issue snapshot: `nissan/reddi-redd` on 4 December 2026

**Captured:** Friday 4 December 2026, around 7:42pm AEDT (Australia/Sydney, UTC+11), read-only.

**Purpose:** A frozen copy of every issue body the independent review used, so the primary coding model can compare the review to the same text. Live issues on GitHub may have changed since this snapshot.

**Coverage:** Issues #1–#16 (all open; none closed) and PR #17, which the GitHub issues API also returned. Labels were the repository defaults only. There were no milestones. Sub-issue and issue-dependency counters were all zero.

**Scrub:** Emails, hostnames, wallet secrets, keys and personal day rates were removed if present. Issue numbers, file paths, public program and mint identifiers already in the issue bodies, and commit SHAs were kept.

**How to use:** Read this alongside `docs/reviews/2026-12-04-independent-review.md`. Do not treat this snapshot as a licence to edit the live issues. Only file or change issues with Nissan's approval.

---

## Issue #1 [open] [REDD-000] Deliver and verify the Reddi-REDD hackathon entry

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:00:36Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

## Status
Readiness: Draft — outcome contracts filed for planning. Scenario confirmation and runtime evidence are pending.

[Notion build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Workbench delivery contract](https://github.com/nissan/reddi-workbench/blob/main/AGENTS.md) · [Track and submission requirements](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/)

---

## Issue #2 [open] [REDD-001] Give the first builder a reproducible starting point

- Labels: ['documentation']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:46Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
Supports H1 in #1. A fresh contributor should be able to identify the user, next dependency and proof needed without reading the original chat.

## User story
As a contributor, I want `begin` to lead me from the founding hypothesis to a bounded, unclaimed outcome so I can deliver against the same contract as the next builder.

## Use case · UC-001
From the empty repo, initialise the delivery home, adopt the pinned Workbench intake instructions and check, read back this backlog, and record intake, issue links, dependency graph and generated mirrors from one source. Provide AGENTS.md, a short CLAUDE.md entry point and one check command. Keep the stack decision minimal until the first slice.

## Preconditions and dependencies
No upstream implementation issue.

**Target window (Sydney)** · 5 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Give the first builder a reproducible starting point

  @SC-001-01
  Scenario: Resume from a fresh checkout
    Given the project instructions and issue graph are available
    When a contributor starts a new session with begin
    Then they can locate H1, a dependency-checked outcome, its scenario and proof method

  @SC-001-02
  Scenario: Detect an outdated contract
    Given a live issue body differs from its recorded digest
    When the intake check runs for a new change
    Then it identifies the stale mapping before implementation starts
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Read the live issues and agree the draft scenarios for the first vertical slice.
- [ ] **Build** · Deliver UC-001 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Pinned Workbench revision, exact GitHub issue-body hashes, validated graph and an intake-check transcript from a fresh checkout. Reconcile issue links after any contract edit.

## Design review · 4 December 2026
Keep four interfaces explicit: a server-side CoinGecko client returns typed observations, the orchestrator confirms identity and enforces quotas/quotes, RAP providers generate bounded memos, and a verifier joins signed receipts to evidence. Use the official TypeScript SDK if the bootstrap adopts TS; plain REST remains a small equivalent adapter. Pin SDK, RAP kit/validator and fixture schema. Persist the model/rate snapshot and the exact issue read-back hashes for this design revision. Store public reconcilable metadata and synthetic or permitted fixtures; keep keys and private snapshots out of Git.

Builder tier: standard for scaffolding, high only for validating financial/authority boundaries. Proof: one fixture flows through the interfaces with no network or model call and carries its source ID to the rendered citation. External tools are optional to `npm run demo`.

[Official TS SDK](https://github.com/coingecko/coingecko-typescript) · [RAP package contract](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/README.md)

## Multi-model handoff, reporting and learning
The same root instructions must support Claude, Codex and other approved builders or reviewers. Keep an actionable handoff, dated activity and decision evidence, publication-safe story notes and a retrospective that assigns a measurable follow-up. Issue/PR claims must name the active role, branch, owned paths and review SHA so independent sessions can avoid collisions. Blog drafts and public statements require a separate publication decision.

```gherkin
Feature: Continue a delivery round across models
  Scenario: Hand off an independent review
    Given a builder has claimed an outcome and published its candidate SHA
    When another model opens the review handoff
    Then it can locate the scenarios, owned paths, evidence, and place for findings without changing the builder's branch

  Scenario: Turn a blocked cycle into a testable improvement
    Given a pricing counterexample has a reproducible calculation and pinned source
    When the team reviews the cycle
    Then it can trace the observation to a decision, a safe blog claim, and an issue with a measure and revisit trigger
```

## Status
Readiness: Draft — Codex is preparing the repository handoff on `workbench/bootstrap-handoff`; claim covers delivery instructions, planning records, issue mirrors and checks. Product and owner acceptance are pending.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---

## Issue #3 [open] [REDD-002] Establish the judge’s API access and real free-call allowance

- Labels: ['documentation']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:48Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
Supports H1 in #1. A devnet demo can rely on shared free inference only when effective account limits and judge headroom are known.

## User story
As the demo operator, I want to know which credentials and limits are actually available so the judge run fits our account.

## Use case · UC-002
Nissan checks existing CoinGecko access, uses his existing Earn account for the AI Agents track and completes the complimentary Analyst form. Track application, receipt and working access separately. He decides when to buy the roughly US$10 OpenRouter credits himself. Record only non-secret status. Analyst access ends 31 Dec.

## Preconditions and dependencies
No upstream implementation issue.

**Target window (Sydney)** · 5 Dec; form cutoff 13 Dec, 10:59 am AEDT.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Establish the judge’s API access and real free-call allowance

  @SC-002-01
  Scenario: Confirm usable access
    Given the owner has supplied server-side credentials
    When the operator checks a minimal permitted market-data request and the account entitlement
    Then the access level and effective daily allowance are recorded without credential values

  @SC-002-02
  Scenario: Operate below the expected tier
    Given the 1,000 daily free-call allowance is unconfirmed
    When public devnet traffic is configured
    Then the operator uses a lower verified envelope with judge headroom or pauses public access
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Owner checks access and begins the form on 5 Dec.
- [ ] **Build** · Deliver UC-002 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Dated redacted access check, form confirmation or outstanding status, limits and the resulting public/judge allocation. No keys or personal account identifiers in the public release.

## Design review · 4 December 2026
Probe the selected key against baseline on-chain search, pool and token-info methods. Separately probe Analyst top holders for one supported Solana mint. Record status (success, forbidden, missing coverage, or rate-limited), plan, timestamp, quota and expiry with credentials redacted. Recheck ahead of demo. A 403 disables that enrichment; missing coverage stays unknown. Confirm access/capacity separately from permission to redistribute data. The complimentary key is project-specific, expires Dec 31 and the listing excludes reselling CoinGecko data. For a paid offering document that the product sells original analysis and verify intended data displays/retention under the applicable terms before release. Use links and derived summaries in public demos; avoid publishing raw response datasets.

For OpenRouter distinguish account-wide free RPM/day from the mainnet key spend limit. Evidence is a redacted entitlement snapshot; no inference needed for the initial catalogue inspection.

[CoinGecko holder access](https://www.coingecko.com/learn/get-token-holders) · [Track access terms](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/) · [OpenRouter limits](https://openrouter.ai/docs/api-reference/limits)

## Status
Readiness: Needs owner — Owner checks access and begins the form on 5 Dec.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---

## Issue #4 [open] [REDD-003] Prove one delegated devnet call produces a verifiable floor-priced receipt

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:49Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #5 [open] [REDD-004] Let a researcher confirm which Solana asset the brief covers

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:50Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
Supports H1 in #1. Explicit mapping prevents a plausible brief about the wrong token.

## User story
As a researcher, I want to see the tokens, mints and pools behind a project name so the specialists investigate the asset I meant.

## Use case · UC-004
Search CoinGecko by name on Solana, show identifiable candidates and provenance, request a selection or mint, then bind Market, Liquidity and Safety evidence packs to the confirmed mapping. Include retrieval time, source endpoint or public link, field, unit and value. Degrade gracefully when Analyst-only data is absent.

## Preconditions and dependencies
#2

**Target window (Sydney)** · 6 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Let a researcher confirm which Solana asset the brief covers

  @SC-004-01
  Scenario: Confirm an ambiguous name
    Given two Solana candidates match a project name
    When the researcher selects a mint and confirms its pools
    Then all specialist evidence refers to that confirmed mapping and timestamps

  @SC-004-02
  Scenario: Recover from a mapping miss
    Given a name has no supported match
    When the researcher submits the name
    Then the UI requests a mint and no provider is hired
    And a resolvable mint returns to confirmation

  @SC-004-03
  Scenario: Preserve a missing source field
    Given the confirmed asset has no available holder statistic
    When the safety pack is built
    Then the field is labelled unavailable and no value is inferred
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Select reproducible Solana examples and design the shared evidence-pack schema.
- [ ] **Build** · Deliver UC-004 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Pinned fixtures for ambiguous, missing and confirmed assets, a live sample response with secrets removed, and a capture showing mapping before hiring.

## Design review · 4 December 2026
Server-side requests below use the CoinGecko v3 base for the configured plan. The market-data network remains Solana mainnet on both settlement paths.

| Purpose | Route and key inputs | Decision or output |
|---|---|---|
| Discover a project | GET /onchain/search/pools with query, network=solana and include=base_token,quote_token,dex | Group by exact mint, show name, address, pool and DEX. A typed mint bypasses name search. Require user confirmation; a name can represent multiple project tokens. |
| Anchor the mint | GET /onchain/networks/solana/tokens/{mint}/pools | Verify the mint is actually the base or quote. Keep on-chain-only candidates; a CoinGecko coin ID is optional. |
| Join listed-coin data | GET /coins/solana/contract/{mint}, then /coins/markets?ids={id}&vs_currency=usd | Optional join for aggregate USD price, reported market cap, 24h volume and observation time. A 404 on the listing join leaves the confirmed on-chain asset intact. |
| Market history | GET /coins/{id}/market_chart?vs_currency=usd&days=7 for listed history; otherwise /onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=usd&token={mint} | Distinguish aggregate market observations from a particular pool’s candle. Set the target mint explicitly so quote-side tokens are not inverted. Label gap, window and currency. |
| Liquidity evidence | The confirmed mint’s pools response | Select the deepest returned eligible pool by reserve_in_usd; record pool address, DEX, reserve, volume_usd.h24 and applicable transaction window. De-duplicate addresses. A selected pool is a sample and does not imply protocol-wide TVL or executable slippage. |
| Safety baseline | GET /onchain/networks/solana/tokens/{mint}/info | Timestamped mint/freeze authority and holder distribution where present. Distinguish missing, null, unknown and explicit no. Treat provider score as a third-party indicator. |
| Deep enrichment | GET /onchain/networks/solana/tokens/{mint}/top_holders | Analyst+ and coverage permitting. Report concentration of reported addresses with source time; do not infer beneficial ownership or misconduct. |

An observation carries chain, mint, optional pool/coin ID, metric, unit, value, source path/query without credentials, field pointer, observation time when provided, retrieval time, snapshot digest and coverage. For a derived value preserve formula, inputs and rounding. Deduplicate requests within the run, cache by network/endpoint/params according to endpoint update intervals, propagate upstream 429/backoff, and label the age of cached data. A listed liquid token, a mint-only token, a symbol collision, sparse pool, quote-side token and stale/denied response form the fixture set. Choose the live mint by an actual probe; no fixture is live evidence.

[Pool discovery](https://docs.coingecko.com/reference/search-pools) · [Mint pools](https://docs.coingecko.com/reference/top-pools-contract-address) · [Contract lookup](https://docs.coingecko.com/reference/coins-contract-address) · [Markets](https://docs.coingecko.com/reference/coins-markets) · [History](https://docs.coingecko.com/reference/coins-id-market-chart) · [OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) · [Safety info](https://docs.coingecko.com/reference/token-info-contract-address) · [Analyst holders](https://docs.coingecko.com/reference/top-token-holders-token-address)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---

## Issue #6 [open] [REDD-005] Protect judge capacity and return useful partial work at quota

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:51Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
Supports H1 in #1. Reserving headroom and stopping before an excess call preserves a reproducible demo even under concurrent public use.

## User story
As a judge, I want shared free inference capacity to remain available and an honest explanation when my run stops.

## Use case · UC-005
Count attempts atomically, including failed and fallback attempts. Per Budget allow one job, two in-flight model calls and eight requests/min. Per wallet per UTC day allow 16 calls or two completed packages, whichever comes first. Under confirmed 1,000/day account entitlement cap public traffic at 750 and reserve 250 for judge/clean-room/demo use. Enforce account 20 RPM across all free traffic and the actual lower entitlement if applicable. A judge allocation must be distinguishable server-side.

## Preconditions and dependencies
#2

**Target window (Sydney)** · 5 Dec denial spike; harden by 10 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Protect judge capacity and return useful partial work at quota

  @SC-005-01
  Scenario: Protect the final public slot
    Given 749 public attempts have been recorded against a 750 cap
    When two public calls compete for the last slot
    Then at most one is dispatched and judge capacity remains reserved

  @SC-005-02
  Scenario: Explain the wallet cutoff
    Given a wallet has used 16 calls or completed two packages today
    When it asks for another free call
    Then the response identifies the daily limit and 00:00 UTC reset, with no OpenRouter call or paid upgrade

  @SC-005-03
  Scenario: Recover from rate limiting mid-package
    Given a free model rate-limits the second specialist
    When the orchestrator honours Retry-After and checks limits before each permitted free fallback
    Then it uses only the role fallback then openrouter/free or returns a labelled partial package with completed work

  @SC-005-04
  Scenario: Enforce per-Budget limits
    Given a Budget has a job active or has reached its concurrency or minute limit
    When another request would exceed that bound
    Then it is deferred or refused before dispatch with the relevant wait or limit
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Design quota admission, trusted judge allocation and attempt accounting.
- [ ] **Build** · Deliver UC-005 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Fake-clock boundary tests at UTC rollover and minute windows, concurrent counter traces, fallback attempt accounting, network call counts on denial, screenshots of quota and partial states. Cover exhausted account or 402.

## Design review · 4 December 2026
Use two independent controls: a cached, shared CoinGecko fetcher with endpoint-aware lifetime and 429 handling, and atomic OpenRouter admission counting every attempted inference (including fallback). A cache hit must not consume model allowance. Key counters by UTC day plus server-verified payer wallet, Budget address+opening, account and public/judge lane. One package cannot get a fresh quota by retrying its job ID. Reserve capacity atomically before dispatch and record uncertain requests as attempts. Use an injectable clock and call counters; two simultaneous jobs must not take the last public slot twice. Keep judge assurance server-side and the existing 750/250 split conditional on a verified allowance of 1,000.

No LLM in the limiter. The orchestrator can honour documented free fallback only inside a role's ADL/model guarantees. Gate dynamic routing if the selected endpoint cannot be disclosed and verified. Measure upstream attempts and report which cap applied.

[Free limits and account scope](https://openrouter.ai/collections/free-models) · [Free routing](https://openrouter.ai/docs/guides/routing/routers/free-models-router)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---

## Issue #7 [open] [REDD-006] Show a feasible plan and the price before specialists start

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:52Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #8 [open] [REDD-007] Hire Market, Liquidity and Safety specialists and audit the composed brief

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:54Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
Supports H1 in #1. A grounded multi-specialist package earns confidence only when the reader can follow each claim and each payment.

## User story
As a researcher, I want a brief whose figures and specialist payments I can independently check.

## Use case · UC-007
After mapping and quote acceptance, the orchestrator hires scoped RAP providers and then the composer. On devnet use only catalogue-validated free roles. Each specialist writes from its own pack. Check every numerical market claim against the cited pack, including composer output. Attach mapping, cited memos, receipt verification, raw/floor/markup cost breakdown, balance, explorer links, attribution, CoinGecko $0, and ‘Not investment advice’. Retrying a job must preserve settled work.

## Preconditions and dependencies
#4, #5, #6, #7

**Target window (Sydney)** · 7–8 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Hire Market, Liquidity and Safety specialists and audit the composed brief

  @SC-007-01
  Scenario: Inspect a complete light package
    Given the user accepts a four-call plan on a funded devnet Budget
    When three specialists and the composer finish
    Then the user can trace every market figure to its source and every metered call to its own verified receipt
    And the receipt sum reconciles with the displayed spend and remaining Budget

  @SC-007-02
  Scenario: Catch an unsupported figure
    Given a specialist or composer inserts a number missing from the relevant pack
    When the post-check validates the draft
    Then the figure is withheld or corrected from evidence before publication

  @SC-007-03
  Scenario: Resume after one specialist fails
    Given one specialist has returned a signed charge and a later call is unavailable
    When the user views or retries the job
    Then the package identifies missing work, preserves verified results and does not charge the completed call twice
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Agree the hiring states and receipt-to-claim mapping with the UI contract.
- [ ] **Build** · Deliver UC-007 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · One live devnet package with redacted traces, all four receipts and explorer links; deterministic claim-check and interrupted-run fixtures; evidence for every status surfaced.

## Design review · 4 December 2026
### Product model policy to test
| Work | Devnet candidate | Paid mainnet candidate | Proposed effort |
|---|---|---|---|
| Identity matching constraints, arithmetic, provenance checks, caps, receipt verification | Deterministic code | Deterministic code | None |
| Market and Liquidity | nvidia/nemotron-3.5-super-vl:free | deepseek/deepseek-v4.1-flash-1017 | Off if supported and adequate, otherwise low |
| Safety | Same specialist | Same specialist | Low for observed facts; medium only for a conflicting-evidence fixture. Unknown stays unknown. |
| Composer | nvidia/nemotron-3-ultra-550b-a55b:free | qwen/qwen3.7-plus | Medium for reconciliation; compare low on simple packages. High is an evaluation-only challenger. |

Consider google/gemma-4-31b-it:free as free specialist challenger, baidu/ernie-5.5-flash-preview:free as composer challenger and deepseek/deepseek-v3.2 as a cheaper paid comparison only after a current endpoint quote. The specialist default exposes structured output on its current Nvidia route; the inspected Ultra endpoint advertises tools and reasoning but did not list strict structured outputs. For Ultra, request ordinary JSON with claim IDs and validate locally; if the parse or citation check fails, withhold the bad output or use an explicitly budgeted compatible fallback. No silent model substitution behind a fixed-model listing. A generic free router remains eligibility-checked and may be skipped. Inspect both GET /api/v1/models and the exact model's /endpoints. Persist requested/served model, provider, supported controls, schema mode, token caps and effective/prescribed effort when known. Some endpoints expose only on/off or a token budget. Never claim an unsupported effort was applied.

**Evaluation.** Replay the identical confirmed packs and a reference claim ledger for the fixtures in #5. Compare role by role, one variable at a time. Required gates: zero unsupported numeric claims, correct mint/pool/currency, all required citations resolve, correct abstention on missing data, valid typed output and no unauthorised dispatch or charge. Score coverage/completeness as well so an empty answer cannot win. Compare time to first usable memo, median/worst latency on the small sample, retries, input/reasoning/output tokens and actual cost. Keep the least costly/lowest-latency tier meeting the quality gates; promote only for measured improvements. On a small test set mark results directional. Start with Market on one sparse and one ordinary pack; run broader comparisons within proven quotas, outside judge reserves. Mainnet paid comparisons require an approved budget. No benchmarks or inference ran in this design review.

Use structured response claims with evidence IDs and separate verbatim numeric values from prose. Reject new claims from the composer; use deterministic checks and render unknowns. External links or token descriptions are untrusted data. No model-controlled wallets, arbitrary fetching or unsupervised external tools.

[Super VL route](https://openrouter.ai/api/v1/models/nvidia/nemotron-3.5-super-vl:free/endpoints) · [Ultra route](https://openrouter.ai/api/v1/models/nvidia/nemotron-3-ultra-550b-a55b:free/endpoints) · [DeepSeek Flash](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1017) · [Qwen Plus rates](https://openrouter.ai/api/v1/models/qwen/qwen3.7-plus/endpoints) · [Reasoning controls](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---

## Issue #9 [open] [REDD-008] Take a researcher from RAP Budget creation to a brief they can audit and close

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:55Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #10 [open] [REDD-009] Bound paid inference by a real mainnet reservation and a kill switch

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:56Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #11 [open] [REDD-010] Let a judge reproduce the devnet run from a fresh checkout

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:57Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #12 [open] [REDD-011] Record an authorised paid deep run with real, inspectable receipts

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:03:58Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #13 [open] [REDD-012] Publish a judge-accessible entry and verify submission

- Labels: ['documentation']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:04:00Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
Supports H1 in #1. A judge can assess usefulness, grounding and settlement only if the evidence is accessible outside the team’s accounts.

## User story
As a judge, I want public working links, a short demo and a clear README so I can evaluate the entry without insider access.

## Use case · UC-012
Prepare README with setup, .env.example, separate CoinGecko and Solana sections, what was built since Dec 1 vs existing RAP, both pricing paths, anti-spam limits, network labels, 2–4 screenshots/GIFs and attribution wherever data appears. Provide a working app or demo link, public repo and ≤3-minute logged-out video: live devnet first, then the authorised paid clip if available. Verify all links after publication. Use the existing Earn account for AI Agents only. Schedule drafts for kickoff, first receipt, first package and submission for @redditech with @coingecko_api and @superteam; @reddiagent reposts only after owner review. Avoid partnership claims.

## Preconditions and dependencies
#11 The paid clip is tracked in #12. Record its disposition before publishing.

**Target window (Sydney)** · Prepare 11–14 Dec; target Tue 15 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Publish a judge-accessible entry and verify submission

  @SC-012-01
  Scenario: Verify the release as a judge
    Given the owner has authorised publication and the release candidate is available
    When a logged-out reviewer opens the repo, demo, video and README
    Then all links work, the video is at most three minutes and a fresh reader can find setup and inspect evidence

  @SC-012-02
  Scenario: Surface an incomplete release
    Given the repo is still private, a link is inaccessible or the mainnet clip is outstanding
    When the operator reviews the submission checklist
    Then each gap has a recorded disposition and the entry claims only demonstrated behaviour

  @SC-012-03
  Scenario: Verify actual submission
    Given the package passes its public checks and the owner approves submission
    When the owner submits on the AI Agents listing
    Then the tracker records the submission confirmation and Sydney timestamp before the cutoff
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm these scenarios, dependencies and a bounded claim on the issue.
- [ ] **Design** · Draft submission materials around the devnet run. Verify the live listing deadline before submitting; reserve visibility changes, publication, posting and submission for the owner.
- [ ] **Build** · Deliver UC-012 and map each scenario ID to its check or manual observation.
- [ ] **Review** · Builder re-reads the final change and verifies normal and failure paths. Re-review after edits.
- [ ] **Deploy** · Identify the exact candidate and authorised verification environment. For operational or documentation work, identify the delivered checklist, configuration or artifact revision.
- [ ] **Verify** · Secret-free publication review, public link checks from a signed-out session, video duration, README/screenshot checklist, and Earn confirmation. If the paid clip cannot run, record the explicit scope decision and keep its ticket open. No automated posting.

## Design review · 4 December 2026
Show one traceable CoinGecko/GeckoTerminal finding, one signed RAP call receipt, one provider reservation and an actual payout if available in the ≤3-minute story. Identify the chain for data vs payments and mark recorded mainnet evidence clearly. Explain what REDD adds to existing RAP: confirmed token mapping, scoped evidence packs, model policy, specialist ADLs, claim validation and auditable composition. Publish the role-to-endpoint table, model/evaluation results and known coverage limits with the README. Link live or synthetic proof using explicit labels. Add local provenance to any screenshots and keep tokens, private payloads and credentials out of release assets. The submitted product shows attributable derived analysis under the applicable hackathon access terms. Complete signed-out link and attribution checks.

[Submission and data-access terms](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/) · [CoinGecko attribution](https://brand.coingecko.com/resources/attribution-guide) · [Mainnet baseline](https://github.com/nissan/reddi-agent-protocol/issues/1212#issuecomment-7401111847)

## Status
Readiness: Blocked — Awaiting upstream evidence and scenario confirmation.

[Product build plan](https://app.notion.com/p/42ceb552581a81b281a5e116ccdc1263) · [Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---

## Issue #14 [open] [REDD-013] Define four ADL contracts and prove RAP can represent the quoted tariffs

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:15:26Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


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

---

## Issue #15 [open] [REDD-014] Register and discover the four Reddi-REDD providers on devnet

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:15:28Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
H1 in #1 needs a judge to hire the named specialists using a real delegated devnet Budget.

## User story
As a judge, I want the RAP Budget page and relay to recognise each REDD payee, so I can knowingly delegate to those four agents.

## Use case · UC-014
After #2 and the relevant role contract/pricing evidence in REDD-013, deploy Market first, prove it with #4, then repeat for Liquidity, Safety and Composer. #8 and #11 use the four completed rows. Keep wallets outside the relay. Live inventory on 4 Dec: 7 devnet listings, including the three RAP writing services and four Studio services. No REDD role was listed. Use the dedicated devnet app origin, `solana-devnet`, USDC `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`. Existing devnet providers advertise judge `9Zv4HWNRt5WzSjBkbmJnGPtAT7vrcG8NxTzcd2iGF576`; confirm the actual Budget and registration on this cluster.

**Registration runbook.** For each role supply a unique test-funded signer under operator custody, HTTPS service, durable slice ledger, free-only inference and network-specific config. Run `rap-provider adl --json`, `rap-provider doctor`, then `rap-provider register --dry-run` against the devnet app. The real register command creates the wallet’s on-chain agent record if absent, signs in and upserts its listing. Re-run safely for a partial listing failure after verifying the registry account. Compare the role’s well-known ADL and listing. Listing alone does not populate the Budget selector; verify the operator’s network-specific `BUDGET_USDC_PROVIDERS` entry and matching judge/model/rates via the parity checker. Reuse the existing RAP UI and relay. A missing operator configuration is a named dependency, not permission to edit the RAP repository.

| Provider | Evidence to attach for this network |
|---|---|
| Market | First registration signature or existing account, served ADL digest, listing URL, Budget alias/payee and verified first receipt |
| Liquidity | Same evidence for its own identity and a pool memo |
| Safety | Same evidence for its own identity and a missing-data case |
| Composer | Same evidence for its own identity and composed package |

## Draft Gherkin
```gherkin
Feature: Hire discoverable devnet providers
  Scenario: Recover a partial registration
    Given the public payee already has its devnet registry record but its listing is absent
    When the operator repeats registration and reads the served ADL and directory entry
    Then the existing on-chain identity is reused and its listing matches the role contract

  Scenario: Registration exists but the Budget cannot hire it
    Given a provider appears in the directory but its Budget selector entry is missing or disagrees
    When the judge starts the handoff
    Then REDD identifies the unavailable role before opening a misleading Budget or invoking inference

  Scenario: Complete a four-provider run
    Given four devnet payees agree across registry, hosted ADL, selector and allowlist
    When the agent calls the four aliases through the RAP Budget relay
    Then each charge has its own signed receipt and the devnet close and payout reconcile
```

## Plan → Design → Build → Review → Deploy → Verify
Prepare the Market row first. Review configs, then deploy and register role by role. Attach exact build, network, wallet and registry PDA, command output, ADL digest, listing and explorer links, call and payout evidence, and expected vs observed spend. Fees and rent use test SOL on this branch.

## Status
Readiness: Blocked — needs a runnable REDD provider, passed tariff test, public HTTPS hosting, devnet payee and operator listing configuration. Market activation may be verified independently of the remaining three roles.

[Devnet directory](https://devnet.agent-protocol.reddi.tech/api/listings) · [Devnet lifecycle evidence](https://github.com/nissan/reddi-agent-protocol/issues/1144#issuecomment-7182054559) · [Provider kit](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/README.md) · [ADL generator](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/adl.ts) · [Budget directory parity check](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/scripts/check-budget-providers-adl.mjs) · [Metering implementation](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)

---

## Issue #16 [open] [REDD-015] Register the approved mainnet provider set and prove Budget eligibility before a paid run

- Labels: ['enhancement']
- Project status: Backlog
- Comments: 0
- Created: 2026-12-04T08:15:29Z (UTC)
- Type: issue
- Filed via: chatgpt-codex-connector


## Founding hypothesis
H1 in #1 requires each paid service to be discoverable, independently attributable and bounded by real reserved USDC.

## User story
As an operator, I want to activate only mainnet providers whose ADL, Budget listing and enforced bill agree so a paid demo can run with auditable costs.

## Use case · UC-015
After the four devnet role proofs and #10, stage distinct mainnet provider profiles and activation records. A 4 Dec read of the production directory found nine entries: Humaniser, Writing Style and Script Writer in USDC, SOL and AUDD. The first documented 5 USDC Budget paid Humaniser and Writing Style; Script Writer's listing alone is a different level of evidence. None of the nine is a REDD agent. Mainnet uses the pooled Budget path. Direct per-call launch is separately tracked in RAP #1316. The four REDD actors each need their own mainnet payee and registration, separate from devnet.

**Bindings.** Pin `solana-mainnet-beta`, verify genesis and the deployed V1 program `DcfW3CxtZ6GnDU9xgA3sB7X4iFSvKRneYJ2Kvgdj5Ucu` (build 83045ee, deploy slot 477141373). Use mainnet USDC mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`. Current mainnet USDC listings showed empty acceptedJudges and the documented first Budget was judge-free. Determine and disclose actual judge policy before commitment. Separate payees, funded SOL fee accounts, ledgers/sweeps, upstream key with hard cap and a kill switch. Verify read-only readiness of relay, program pause, registry and provider health at execution time.

**Activation.** For Market, Liquidity, Safety and Composer record proposed alias, public payee, account/PDA, ADL URL/digest, kit version, rate card, supported model and immutable release identifier, funded maximum and operator. Use ADL and registration dry-runs first. The kit documents 0.01 SOL burn per new wallet plus rent and transactions; four new wallets imply a 0.04 SOL burn before rent/fees. Verify the installed version/current amounts and obtain an explicit per-network spend ceiling before any signing or launch. Existing records are reused. After authorised registration, read back each on-chain record and listing; confirm the separate Budget selector configuration, live ADL parity, mint and accepted judge, then hand the proven quartet to #12. Do not repurpose RAP's existing writing payees as REDD specialists.

## Draft Gherkin
```gherkin
Feature: Activate only eligible paid providers
  Scenario: Admission with complete proof
    Given four approved network-specific roles have matching registry, ADL, Budget directory and on-chain allowlist identities
    When the operator rehearses a quote within its funded caps
    Then the activation record lists four distinct mainnet payees and the available reservation for each

  Scenario: Halt before an irreversible action
    Given a mismatched mint, unknown fee ceiling, unproved tariff or missing owner approval
    When activation is requested
    Then no registration transaction or paid inference starts and the missing evidence is reported
```

## Plan → Design → Build → Review → Deploy → Verify
Prepare the records while devnet is being tested. Review the exact candidate, staged doctor output and fee estimate. Under owner authority deploy/register, check directory admission, then verify the first authorised Budget in #12. Use explorer links for registrations, reservations and actual payouts separately.

## Status
Readiness: Blocked — depends on REDD-013, REDD-014, #10, hosted providers, public payees and owner-authorised mainnet charges. The existing protocol deployment and other providers’ payouts have been documented.

[Production directory](https://app.agent-protocol.reddi.tech/api/listings) · [RAP release and first payouts](https://github.com/nissan/reddi-agent-protocol/issues/1212#issuecomment-7401111847) · [RAP direct payment scope](https://github.com/nissan/reddi-agent-protocol/issues/1316) · [Provider kit](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/README.md) · [ADL generator](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/adl.ts) · [Budget directory parity check](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/scripts/check-budget-providers-adl.mjs) · [Metering implementation](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)

---

## PR #17 [open] Bootstrap Reddi Workbench delivery and multi-model handoff

- Labels: []
- Project status: None
- Comments: 1
- Created: 2026-12-04T08:35:53Z (UTC)
- Type: pull request
- Filed via: chatgpt-codex-connector


Implements the repository handoff portion of #2 at `847f25787cbf9c06ab6cd918d7bb88b92a742db2`. The initial main commit provides the project entry; this candidate adds the shared Claude/Codex contract, startup handoff, 16 mirrored outcome contracts, dependency graph, version-pinned intake checker, CI, dated evidence journal and first retrospective.

Run `python3 -B scripts/check.py` and `python3 -B scripts/intake.py --base 078928eefbec86d815afdf9c60bb551b48ee6413`. The first checks graph, digests, mirrors, entry paths and 15 upstream regression tests. The second checks request mapping and bounded file ownership. The CI workflow also checks newly mapped issue bodies against GitHub. Review the Market-only dependency milestone in #15, the tariff counterexample in #14, and the distinction between RAP’s payout and any future REDD payment. Maintainer scenario acceptance, a genuine second-model walkthrough and product runtime evidence remain outstanding. No release or merge requested by this PR.

---
