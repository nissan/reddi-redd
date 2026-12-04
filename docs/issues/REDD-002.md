# [REDD-002] Establish the judge’s API access and real free-call allowance

[GitHub issue #3](https://github.com/nissan/reddi-redd/issues/3) · Generated from the versioned issue readback.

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
