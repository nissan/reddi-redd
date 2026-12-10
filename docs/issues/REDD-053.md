# [REDD-053] Go deeper on each brief section (replaces Ask the brief), animated working state, plain declines

[GitHub issue #136](https://github.com/nissan/reddi-redd/issues/136) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. The concierge (#82) is judged on whether its answers can be trusted. Two gaps undercut that. While a free model composes (9 to 26 s live), the reader sees a static "Composing an answer…" line and cannot tell the page is working. And when a question needs data the brief does not hold (owner's example: "similar fake tokens"), it falls back to a generic overview instead of saying it cannot answer. If the concierge shows visible progress and plainly declines out-of-scope questions with answerable alternatives, a judge trusts the answers it does give.

## User story
As a judge asking the brief a question, I want to see that the answer is being worked on, and to be told plainly when the brief cannot support an answer, with questions it can answer, so I never mistake a guess or a generic reply for an answer.

## Use case · UC-053
1. Owner asked (10 Dec 2026, 15:07 Sydney): "When it is \"composing an answer\" it should be animated to show it is progressing. Also i did a question that it didnt come back with a great answer for, I asked about similar fake tokens, which it may not have had the exact data for or identified endpoints for getting this data from Coingecko or the on chain data. These types of questions it should plainly state it doesn't have confidence to answer and suggest questions it can answer"
2. While an answer is pending, the turn shows an animated working state: a moving progress bar, a placeholder where the answer will draw, the seconds elapsed, and the steps the server runs (read the brief's evidence, compose from the catalog, check every figure). After 20 s it says a rule-based answer follows if the model runs out of time.
3. With prefers-reduced-motion, nothing moves: the bar and placeholder are static, the elapsed seconds still count.
4. A question outside the brief's evidence (other or lookalike tokens, price predictions, buy or sell advice, news, team or social data) gets a decline: "I don't have the confidence to answer that from this brief", one sentence on what data is missing, and three to four suggested questions the brief can answer, as buttons that ask them.
5. Known out-of-scope patterns are declined before any model call. A model may also decline (a `decline` reply) when the question needs data outside the observations; its reason must pass the claim checker or a fixed reason is used.
6. A question that matches no known topic, with no model available, is declined the same way instead of returning the generic overview. "Summary" or "overview" questions still get the overview.
7. Every suggested follow-up is itself answerable (in scope).

8. Owner asked (10 Dec 2026, 15:17 Sydney): "In ask the brief we feel like the specialist agents had more to say than we see on the DD page rendered, can one of the pre-set tasks be to ask it to go into more details about one of the sections and that way we get the specialist agent to dive deeper into what it found?"
9. Owner asked (10 Dec 2026, 15:18 Sydney): "so let's get rid of the Research concierge \"Ask the brief\" since that's too open ended to refine for the hackathon parameters, and instead sprinkle the \"Go deeper\" buttons on each brief's topic and that opens up the same popover like Ask the brief does but with the prepopulated question we know it can answer and we know we get good A2UI returns for and generate that."
10. The "Ask the brief" launcher and free-text box are removed. Each answer card and specialist section of the brief has a "Go deeper" button that opens the popover with that specialist's preset question.
11. Going deeper reads the stored run only (no specialist is re-hired, nothing is paid): the specialist's verdict, every sentence it wrote with its check result, then the figures it was given but did not mention (pool reserves as bars). The run does not store the specialists' raw replies, so this is everything they produced that the brief keeps.
12. The server keeps the decline path (items 4 to 6) because `/api/ask` still accepts any question.
13. Owner asked (10 Dec 2026, 15:51 Sydney): "yes and for our hackathon demo our go deeper part will be on post quantum of the security tab so we need to make sure we are really good here so the demo shines when we go deeper and get all that rich information on post quantum readiness for a token, select from one of our blue chip tokens in Solana and then do it for one of our meme coin tokens like Bonk"
14. Go deeper on Post-quantum exposure lays out everything the run's key trace (#111) recorded: the headline count of Ed25519 wallet keys behind the token's own controls and the fewest signatures to exercise one; at a glance, post-quantum verifiers live on mainnet, the issuer's plan, and the keys behind the programs it depends on; each control with who signs, quoting the stored note for any control a key could exercise; the issuer's and network's plans, the team's channels and the verifier register; CoinGecko News and Insights counts, quoting a found article; then the section's sentence audit. Plain labels, every quoted note cited by its ID, read from the stored run, nothing paid. Proof on the live JUP v6 run and a v6 BONK run.

Not in scope: lookalike-token detection itself. The report on this issue states whether CoinGecko or on-chain data could support it and at what cost; building it needs the owner's ask.

## Preconditions and dependencies
Builds on #82 (concierge, PR 83/86 merged). No new secrets, no spend, no provider change.

**Target window (Sydney)** · 10–11 Dec, before the demo videos.

Readiness: Ready. Owner asked on 10 Dec; the scenarios are drafts awaiting human confirmation. Follows #82.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Concierge progress and honest declines

  @SC-053-01
  Scenario: Working state is animated
    Given a reader has asked a question
    When the answer has not arrived
    Then the turn shows a moving progress bar, a placeholder and the seconds elapsed

  @SC-053-02
  Scenario: Reduced motion
    Given the reader prefers reduced motion
    When an answer is pending
    Then nothing animates and the elapsed seconds still show

  @SC-053-03
  Scenario: Out-of-scope question declined
    Given the recorded JUP brief
    When a reader asks "Are there similar fake tokens?"
    Then the reply says it doesn't have the confidence to answer, says what data is missing, and offers questions it can answer
    And no model call is made

  @SC-053-04
  Scenario: Model declines
    Given a model reply {"decline": "..."}
    When the server checks it
    Then the reader sees a decline with suggested questions, not the overview

  @SC-053-05
  Scenario: Suggestions are answerable
    Given any decline
    When the reader taps a suggested question
    Then it is asked and gets an in-scope answer
```

## Plan → Design → Build → Review → Deploy → Verify
- [x] **Plan** · Owner asked 10 Dec; pre-submission per the 9 Dec standing rule.
- [ ] **Design** · Scope gate in src/a2ui/concierge.ts, decline answer shape, client working state.
- [ ] **Build**
- [ ] **Review**
- [ ] **Deploy** · Vercel preview.
- [ ] **Verify** · Preview, desktop and phone.

**Status** · Building (Claude Code, Opus 5.5).


---
_Generated by [Claude Code](https://claude.ai/code)_
