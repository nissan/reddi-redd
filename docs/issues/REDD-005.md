# [REDD-005] Protect judge capacity and return useful partial work at quota

[GitHub issue #6](https://github.com/nissan/reddi-redd/issues/6) · Generated from the versioned issue readback.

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
