# [REDD-012] Publish a judge-accessible entry and verify submission

[GitHub issue #13](https://github.com/nissan/reddi-redd/issues/13) · Generated from the versioned issue readback.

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
