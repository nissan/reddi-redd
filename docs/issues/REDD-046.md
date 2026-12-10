# [REDD-046] Control keys and post-quantum exposure for Solana tokens

[GitHub issue #111](https://github.com/nissan/reddi-redd/issues/111) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. On 2 to 3 Dec 2026 the NSA (with CISA and ONCD) urged an immediate move to post-quantum cryptography after AI-lab discoveries, flagging EdDSA (which includes Ed25519) in its inventory guidance. The same day the Solana Foundation published "Solana Is Going Post-Quantum", which targets opt-in post-quantum backup keys by 31 Mar 2027. No practical Ed25519 break has been shown. On Solana, an address *is* its Ed25519 public key, so every wallet that holds a token power has already exposed its public key on-chain. Today's Safety evidence reads whether mint and freeze authority exist. It does not read who holds them, what kind of key that is, who else can change the token (metadata update authority, Token-2022 extension authorities, the token program's own upgrade authority), or whether a multisig stands behind them. If the brief traces every control key directly and through multisigs and upgrade authorities, and reports how few Ed25519 keys would need to be forged to take over, a reader can weigh exposure to a signature-scheme break against tokens whose controls are renounced or immutable.

**Cheapest test.** Run the check on a recorded token with a single-wallet mint authority and on one with all authorities renounced. Baseline: today's brief shows both only as "live" versus "none".

## User story
As a researcher reading a brief, I want to see which Ed25519 keys control a Solana token, both directly and through multisigs and upgrade authorities, and how few of them an attacker would have to forge, so I can judge the token's exposure if Ed25519 is broken.

## Use case · UC-046
1. Owner asked (10 Dec 2026, 12:41 Sydney): does the due diligence account for the post-quantum vulnerabilities announced in the last few days? We need a way to look at Solana tokens and identify their risk to post-quantum attacks, not only directly but through their multisig account holders or update mechanisms.
2. After the Safety pack reads the mint account, the Researcher collects every **direct control** from free Solana RPC reads: mint authority, freeze authority, Metaplex metadata update authority (legacy tokens), and every Token-2022 extension authority (permanent delegate, pause, scaled UI, transfer hook, metadata pointer and token metadata update authority, transfer fee, and others reported by the RPC).
3. It also collects the **program controls**: the upgrade authority of the token program (Token-2022 or legacy) and of any transfer-hook program. A program owned by a non-upgradeable loader, or one with no upgrade authority, is immutable.
4. It classifies each controlling address:
   - **Ed25519 wallet** (on the curve, so it has a private key): exposed. The address is the public key.
   - **Squads v4 multisig vault** (off curve, matched by deriving the vault address from a multisig account seen in the vault's recent transactions): reads the threshold, voting members, time lock and config authority, and classifies each member the same way. A set config authority can change members alone, so it counts as its own path.
   - **Other program-derived address** (off curve, no private key): controlled by a program, named when found in recent transactions. The exposure moves to that program's upgrade authority and signers, and is reported as not determined when they cannot be identified.
   - **None or immutable**: no key can exercise the control.
5. Indicators, each an observation with its RPC source (method, account, pointer, retrieval time, digest), appended after the existing Safety observations so existing evidence IDs keep their meaning:
   - one observation per control (holder address and kind);
   - `pq_exposed_keys`: the number of distinct Ed25519 wallet keys that can exercise any control;
   - `pq_min_forged_keys`: the fewest Ed25519 signatures needed to exercise the most reachable control (1 for a single wallet, the threshold for a multisig), or not determined.
   - Program upgrade authorities shared by every token on that program are labelled as systemic, not specific to this token.
6. Mitigations (owner follow-up, 10 Dec 2026, 12:50 Sydney: "this is the list of schemes solana is going to support for post quantum, we should research for how to check for this on our DD and also do web search for roadmap plans by each of the token owners or teams"):
   - A holder that acts through a known post-quantum verifier program (Blueshift Vector's Falcon-512, ML-DSA-44, Winternitz and XMSS programs, the route Squads tested for Falcon-512 voting members on 13 Oct 2026) is a **post-quantum signer**. Forging Ed25519 alone does not reach it, but the brief does not claim it is quantum-safe, because the verifiers are unaudited. The verifier's own upgrade authority is traced as a program control.
   - Each run reads whether those verifier programs are deployed on mainnet (`pq_verifiers_live`). MAYO-2 has no program ID we could read, and Solana's native recovery-key program is not deployed yet, so both are listed as not yet checkable. Backup-key registration cannot be read on-chain yet.
   - **Team roadmaps:** a dated, cited register (web research, 10 Dec 2026) holds what each token's issuer or team has said publicly about post-quantum security (`team_pq_plan`), plus the network-level Solana Foundation plan. A token with no entry gets "no published plan found as of 2026-12-10", never "no plan". Live web search per run is out of scope because it would need a paid search API.
7. **CoinGecko** (owner, 10 Dec 2026, 12:56 Sydney: "Where possible, see how the Coingecko API can help us here as well"): `/news?coin_id=` (this coin, and `solana` for the network) and `/insights?coin_id=` (Analyst plan) are filtered for post-quantum terms (`cg_pq_news`, `cg_pq_insights`, `cg_pq_news_solana`), with title, source, date and link, worded as "a mention is not a plan". The coin's `links` (homepage, X, announcement URLs, GitHub) give the team's channels (`team_channels`), which is where a roadmap would be published. On a plan without access, these figures are `unavailable_plan` and are never guessed.
8. The wording is an exposure indicator. It is not a prediction, a safety verdict or a claim that Ed25519 is broken. A failed RPC read gives "not determined", never "none", and never blocks the brief.
9. The brief view shows a "Control keys and post-quantum exposure" panel under Safety, and the Safety specialist may cite the indicators like any other observation. They are on-chain primary reads, so the #99 cross-check lists them as on-chain rather than unverified CoinGecko figures.

## Preconditions and dependencies
Builds on the on-chain mint read (#58), the claim checker (#7) and the cross-check confidence layer (#99, closed). Live reads use `REDD_MAINNET_RPC_URL` (Helius) on Vercel. The cloud sandbox blocks Solana RPC, so live proof is a hosted or Mac run. There is no new key and no spend. The Safety provider prompt names the new indicators, so it takes a provider redeploy.

**Target window (Sydney)** · before the 15 Dec submission (standing rule, 9 Dec).

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Control keys and post-quantum exposure

  @SC-046-01
  Scenario: Single wallet controls the token
    Given a mint whose mint authority is an on-curve Ed25519 address
    When the Safety pack is built
    Then the mint authority is listed as an exposed Ed25519 wallet with its RPC source
    And the fewest keys to forge is 1

  @SC-046-02
  Scenario: Multisig behind the authority
    Given a mint authority that is a Squads v4 vault of a 3-of-5 multisig with no config authority
    When the Safety pack is built
    Then the control shows the multisig, its threshold and its five members
    And the fewest keys to forge is 3

  @SC-046-03
  Scenario: Renounced and immutable
    Given a legacy SPL mint with no mint or freeze authority and no metadata update authority
    When the Safety pack is built
    Then no exposed key is reported for the token's own controls
    And the legacy token program is shown as immutable

  @SC-046-04
  Scenario: Upgradeable token program
    Given a Token-2022 mint
    When the Safety pack is built
    Then the Token-2022 program's upgrade authority is listed as a systemic program control

  @SC-046-05
  Scenario: Unreadable or unidentified controller
    Given an off-curve authority with no recognised program in its recent transactions, or an RPC failure
    When the Safety pack is built
    Then that control is "not determined", nothing is guessed and the brief completes

  @SC-046-07
  Scenario: Post-quantum signer behind a multisig
    Given a Squads 2-of-2 whose second voting member is a PDA that signs through the Falcon-512 verifier
    When the Safety pack is built
    Then that member is a post-quantum signer and the multisig has no Ed25519-only path
    And the verifier's upgrade authority is listed as a program control

  @SC-046-08
  Scenario: Issuer plan and verifier deployment are cited
    Given USDC, whose issuer published a post-quantum plan on 4 Dec 2026, and a token with no register entry
    When the Safety pack is built
    Then USDC cites Circle's statement with its link and date
    And the other token says no published plan was found as of 2026-12-10
    And the brief states how many known post-quantum verifier programs are live on mainnet

  @SC-046-09
  Scenario: CoinGecko News, Insights and team links
    Given a listed coin whose CoinGecko News has one article about its post-quantum migration
    When the Safety pack is built
    Then the brief cites that article with its source, date and link, and lists the team's channels from CoinGecko
    And a plan without News access shows the figure as unavailable on this plan

  @SC-046-06
  Scenario: Existing evidence unchanged
    Given the recorded briefs and the claim-checker and cross-check tests
    When the exposure check is added
    Then every existing evidence ID, sentence audit and test result is unchanged
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · News summary with sources posted to the owner (10 Dec); this issue fixes the outcome.
- [ ] **Design** · `src/verify/keys.ts` chain reader, control collector, classifier, exposure graph; failure handling; fixture replay.
- [ ] **Build** · Map SC-046-01…09 to tests with recorded RPC responses.
- [ ] **Review** · Full diff, negative paths (RPC failure, unknown PDA, config authority, zero-member multisig, loader v4).
- [ ] **Deploy** · Vercel preview or production of the web app after merge; Safety provider redeploy for the prompt.
- [ ] **Verify** · One hosted brief on a live mainnet token showing the panel with live RPC sources.

## Status
Readiness: Ready. Owner asked on 10 Dec; the scenarios are drafts awaiting human confirmation.

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

Sources: [Solana Foundation, 3 Dec 2026](https://solana.com/news/solana-is-going-post-quantum) · [CSO Online on the NSA guidance](`` https://www.csoonline.com/article/4256210/nsa-urges-immediate-post-quantum-shift-after-ai-labs-report-cryptography-breakthroughs.html ``) · [Solana Compass on the Winternitz checksum flaw](```` https://solanacompass.com/news/winternitz-shield-solana-foundation-researcher-releases-tool-for-the-missing-checksum-in-solana-winternitz-v01 ````)


---
_Generated by [Claude Code](https://claude.ai/code)_
