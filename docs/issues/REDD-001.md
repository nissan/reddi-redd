# [REDD-001] Give the first builder a reproducible starting point

[GitHub issue #2](https://github.com/nissan/reddi-redd/issues/2) · Generated from the versioned issue readback.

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
