# [REDD-022] Let judges start the agents on the web, watch their messages, payments and results animate, and replay the flow slowed down

[GitHub issue #33](https://github.com/nissan/reddi-redd/issues/33) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A judge will believe the agents act on their own, paid and grounded, if they watch it happen: the researcher's request fans out to the Market, Liquidity and Safety specialists, each pays and is paid, and each result flows back into the brief with its receipt, while the run is in progress.

**Cheapest test.** Show a judge the live view during one devnet run and ask them to say, without reading the brief, which agents were hired, what each was paid and which one returned last. Baseline unknown.

## User story
As a judge, I want to start the agents from a web page and watch an animated view of who is talking to whom, with the payments and results as they return, so I can see the agent economy working instead of reading logs.

## Use case · UC-022
Extends the #9 researcher web app (the judge's entry point); it does not replace it. The control that starts the agents (asset confirmation, quote acceptance, Run) belongs to #9; this outcome begins when the run starts.
1. After the researcher confirms the asset and accepts the quote in #9, show a flow view: researcher/Budget node in the centre, one node per hired specialist (Market, Liquidity, Safety, Composer), and data-source nodes (CoinGecko, and CoinGecko over x402 where used).
2. Animate each message as it happens, from real run events, never a scripted replay presented as live: request sent, CoinGecko evidence fetched (paid over x402 where applicable), specialist answered with token counts, charge signed and receipt verified, result composed into the brief.
3. Each edge or node opens its evidence: the request, the signed receipt and its explorer link, the charge in USDC, the cited observation ids.
4. Label the network on every frame (devnet test settlement, mainnet data, free inference). A failure or withheld finding animates as such (red edge, reason), not as a success.
5. The run emits a typed, timestamped event stream (server-sent events or polling) that the CLI and the web view share, so the animation and the brief come from the same events. Every run's events are stored.
6. **Slowed replay** (owner ask, 5 Dec): live API and agent-to-agent hops happen in milliseconds, too fast to follow. After a run, and for any stored run, the judge can press Replay and watch the same events at a chosen speed: 1x, 1/5x and 1/10x (default 1/5x), with pause, step to next event and a scrubber. Pacing is adaptive: dense bursts (CoinGecko calls, receipt checks) are stretched so each message stays on screen at least about 0.8 s, while long model waits are compressed into a labelled "specialist thinking" segment with the real duration shown, so a replay of a minute-long run lasts a few minutes, not ten. The view always shows "Replay at 1/5x" and the original timestamps; it is never presented as live.
7. Usable on a laptop screen at the video's recording size; readable at 360 px is a nice-to-have, not required.

## Preconditions and dependencies
Requires #9 (hosted researcher web app and live run) and the paid specialist path from #8. Feeds the demo video and screenshots in #13. Target before the 10 Dec feature freeze.

**Target window (Sydney)** · 7–10 Dec.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Watch the agents work as the brief is produced

  @SC-022-01
  Scenario: Live flow during a paid devnet run
    Given a judge has confirmed an asset and accepted the quote in the web app
    When the specialists are hired and answer
    Then the view animates each request, payment and result as its event arrives
    And each specialist node shows its charge and a link to its verified receipt

  @SC-022-02
  Scenario: A specialist fails or its finding is withheld
    Given one specialist times out or its finding fails the claim checker
    When its event arrives
    Then that edge shows the failure and reason, and no success animation plays for it

  @SC-022-03
  Scenario: Slowed replay of a finished run
    Given a finished run with stored events
    When a judge presses Replay and picks 1/10x
    Then the same events play in their original order, each message visible for at least about 0.8 s
    And long model waits are compressed and labelled with their real duration
    And the view is labelled replay with the speed and the original run time, never live

  @SC-022-04
  Scenario: Pause and step through a replay
    Given a replay in progress
    When the judge pauses and steps forward
    Then exactly one event advances and its evidence (request, receipt link, charge) can be opened

  @SC-022-05
  Scenario: Data API calls appear as their own hops
    Given a run in which specialists use CoinGecko evidence, some of it paid over x402 on Solana
    When the view animates the run
    Then each CoinGecko call appears as an edge from the requesting agent to CoinGecko
    And an x402-paid call shows its USDC amount and a Solana explorer link to the payment

  @SC-022-06
  Scenario: The view agrees with the brief
    Given a finished run
    When the view and the brief's Payments section are compared
    Then they list the same specialists, the same charges and the same receipt signatures, with no extra or missing entries

  @SC-022-07
  Scenario: Every frame says which network it shows
    Given a devnet settlement run that uses mainnet market data
    When any frame of the live view or a replay is shown or captured
    Then it labels settlement as devnet test USDC and data as Solana mainnet, and never shows a devnet charge as mainnet

  @SC-022-08
  Scenario: Stored events carry no secrets
    Given the stored events of any run
    When they are served for replay
    Then they contain no Budget key, API key, RPC URL with a key, keypair or private payload, and a test fails if one is added
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Owner confirms scenarios and the node set; claim.
- [ ] **Design** · Event schema shared by CLI and web; layout and animation library choice; failure states.
- [ ] **Build** · Event stream from the run, view in the #9 app, tests on event ordering and failure rendering.
- [ ] **Review** · Run against a fixture run and a failing-specialist fixture.
- [ ] **Deploy** · With the #9 web app, owner-authorised.
- [ ] **Verify** · One live devnet run recorded for #13.

## Status
**Confirmed owner direction (Nissan, 5 Dec 2026 19:18–19:19 AEDT):** judges activate the agents from a web interface; an animated visualisation shows the agent-to-agent-to-API communication flows as results return; a replay slowed down "5-10x (or whatever multiple makes sense)" lets them follow the playback.

**Scenarios confirmed by the owner** (Nissan, decision card, 5 Dec 2026 19:33 AEDT): SC-022-01 to SC-022-04 plus the five review additions (SC-022-05 to SC-022-08 and the #9 activation boundary).

**Proposed mechanics, still open to change in design:** speeds 1/5x (default) and 1/10x, pause/step/scrubber, about 0.8 s minimum per message, compressed "specialist thinking" segments, a shared typed event stream (SSE or polling), the node set and colours.

**Next action:** a builder designs the event schema with #9, then claims this issue once #9 is far enough along.

Readiness: Blocked (#9).

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

---
_Generated by [Claude Code](https://claude.ai/code)_
