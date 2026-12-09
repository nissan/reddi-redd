# [REDD-041] Restyle the web app so the first screen shows a proven figure

[GitHub issue #97](https://github.com/nissan/reddi-redd/issues/97) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Nissan (9 Dec) finds the web app "not very impactful" next to GapWatch, which had a dark restyle, logos and motion (afterhours PRs 34–36, 40). The home page today is a title, a paragraph and four identical rounded cards in system fonts; nothing on it shows the product's one idea (every number cites its CoinGecko source, and unsupported numbers are withheld). If the first screen *demonstrates* that idea and the run and brief pages share one deliberate type and colour system, a judge understands the product in seconds and the demo video lands harder.

**Cheapest test.** Show the home page for five seconds and ask what makes this research agent different. Baseline: today's home page.

## User story
As a hackathon judge opening Reddi-REDD, I want the first screen to show me what a proven figure looks like, and every page to feel like one confident product, so I trust the brief and remember the entry.

## Use case · UC-041
1. The home page opens with a hero that shows a sample brief sentence: each figure carries its citation chip, and one figure is struck through as withheld with the reason. One short orchestrated reveal plays once (skipped under reduced motion).
2. A brand mark and favicon identify Reddi-REDD; type uses self-hosted faces (no external font request at runtime).
3. A three-step strip says how a brief is made (pick a token, specialists read CoinGecko and are paid per call, the checker cites or withholds).
4. Finished briefs, the start form and recent runs keep every current behaviour, restyled.
5. The run page and the finished brief (reddi-ui catalog, A2UI visuals, concierge, "Report ready" hand-off, citation chips, sentence audit) keep working and pick up the same tokens.

## Preconditions and dependencies
Builds on #79, #82, #87, #89 (all merged). No data, API or catalog change. Demo booth voiceover is paused until this merges (Nissan, 9 Dec); the Reddi-REDD demo is re-recorded against it.

**Target window (Sydney)** · 9–10 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Restyled web app

  @SC-041-01
  Scenario: The hero shows the product's rule
    Given a visitor on the home page at desktop or phone width
    When the page loads
    Then the hero shows a sentence whose figures carry citation chips and one figure withheld with its reason, above the fold

  @SC-041-02
  Scenario: Nothing that worked stops working
    Given the recorded JUP brief and a synthetic run
    When they open
    Then the flow, "Report ready" link, brief visuals, citation chips, sentence audit and "Ask the brief" concierge all render and respond

  @SC-041-03
  Scenario: Reduced motion and keyboard
    Given a visitor with reduced motion and keyboard only
    When they use the home and run pages
    Then no reveal animation plays and every control shows a visible focus ring

  @SC-041-04
  Scenario: Phone width
    Given a 390 px wide screen
    When any page renders
    Then nothing overflows horizontally and the hero sentence wraps cleanly
```

## Plan → Design → Build → Review → Deploy → Verify
- [x] **Plan** · Nissan asked on 9 Dec, before submission; booth paused for it.
- [ ] **Design** · Token plan (below), reviewed against Anthropic's frontend-design skill "templated" tells.
- [ ] **Build** · CSS tokens + fonts + mark, home hero and steps, run page header, brief overrides.
- [ ] **Review** · Builder re-reads the full diff; screenshots before/after at 1440 and 390 px.
- [ ] **Deploy** · Vercel preview; production on Nissan's merge.
- [ ] **Verify** · Screenshots of home, recorded JUP run and concierge at desktop and phone widths.

## Design plan
- **Colour** · Ink `#0B0E1A` (page), Slate `#151A2E` (surfaces), Proof green `#3CCF91` (passed, cited), Receipt amber `#F5B942` (money paid), Citation blue `#7DB8FF` (chips, links), Withheld coral `#FF7A6B` (struck figures). Violet `#8B6CFF` is kept only for the brand mark, echoing GapWatch.
- **Type** · Bricolage Grotesque (display: hero, headings, big figures), IBM Plex Sans (body), IBM Plex Mono only where the content is an identifier (citation IDs, mints, signatures). Self-hosted via @fontsource.
- **Layout** · Left-aligned, 1120 px max. Hero: headline + proof sentence card side by side on desktop, stacked on phone. Sections separated by space and one hairline, not a card per section.
- **Principles** · The citation chip is the visual signature; spend boldness there and keep the rest quiet. Numbering only on the real three-step sequence. One reveal on load; motion elsewhere only answers an action.

## Status
Readiness: Ready — Nissan asked on 9 Dec for a UX/UI review and visual upgrade before submission; scenarios are agent-drafted.

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)


---
_Generated by [Claude Code](https://claude.ai/code)_
