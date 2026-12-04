# [REDD-007] Hire Market, Liquidity and Safety specialists and audit the composed brief

[GitHub issue #8](https://github.com/nissan/reddi-redd/issues/8) · Generated from the versioned issue readback.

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
