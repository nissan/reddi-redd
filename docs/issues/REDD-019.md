# [REDD-019] Compare every Solana wrapper of a tokenized stock on peg gap, liquidity and issuer controls

[GitHub issue #27](https://github.com/nissan/reddi-redd/issues/27) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A researcher holding or buying a tokenized stock on Solana cannot tell from a price feed which wrapper (xStocks, Ondo, Backpack and others) tracks the real share best, or what the issuer can do to their tokens. They will pay for a receipted brief if it compares every Solana wrapper of one stock on peg gap, liquidity and issuer controls, and each figure traces to CoinGecko or to the Solana mint account.

**Cheapest test.** Run the brief for one stock with at least two Solana wrappers (Tesla is the first candidate). Show it to a judge or researcher and ask which wrapper they would hold and why. Record whether they could answer from the brief alone. Baseline unknown.

## User story
As a Solana researcher, I want one receipted brief that compares every Solana version of a tokenized stock so I can choose the wrapper with the smallest price gap, enough liquidity and issuer controls I understand.

## Use case · UC-019
Add a tokenized stock evidence pack alongside the existing Market, Liquidity and Safety packs. It does not change the existing asset flow.
1. Resolve a stock through CoinGecko `GET /rwas/{id}?tokens=true&tokenized_market_data=true` (RWA endpoints, 27 Aug 2026). Keep only tokens whose `platforms` map has a Solana address; record each issuer from `issuer_details`.
2. For each Solana mint, read the onchain price and liquidity from `GET /onchain/simple/networks/solana/token_price/{mints}?include_total_reserve_in_usd=true` and the deepest pool from the existing pools call.
3. Read a reference price for the underlying from `GET /derivatives/underlyings?rwa_ids={id}&underlying_type=rwa` (13 Nov 2026, Analyst plan). If CoinGecko has no underlying price for the stock, fall back to `tokenized_market_data.current_price` and label it as the aggregated tokenized price, not the share price.
4. Derive per wrapper: gap to the reference in basis points, gap to the cheapest wrapper, and liquidity rank. Each derived figure keeps its formula and input observation ids.
5. Read each mint account on Solana (Token-2022 extensions): permanent delegate, pausable config and paused state, scaled UI amount multiplier, transfer hook, default account state. Report them as issuer controls with a plain explanation, not as rug flags, when the issuer is a recognised RWA issuer from CoinGecko. A multiplier other than 1 changes the price per share, so the gap is computed on the per-share price and the brief says so.

**Interfaces.** `CoinGeckoClient.rwa`, `.onchainTokenPrices`, `.underlyings`; `equityPack(client, mintReader, rwaId)` returning an `EvidencePack` with role `equity`; a `MintReader` interface with an RPC implementation and a fixture implementation. CLI: `npm run demo -- --stock <rwa-id>`.

## Preconditions and dependencies
Builds on the evidence contract and fixture demo merged in #20 (issue #5 still open for researcher confirmation). Uses the Analyst CoinGecko key from #3 for the live run. Does not touch the RAP payment path from #4, #15 or PR #26.

**Target window (Sydney)** · 5–8 Dec, before the 10 Dec feature freeze.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Compare the Solana wrappers of one tokenized stock

  @SC-019-01
  Scenario: Brief compares every Solana wrapper
    Given a stock whose CoinGecko RWA record lists two or more Solana tokens
    When the researcher requests the tokenized stock brief
    Then the brief lists each wrapper with issuer, mint, onchain price, liquidity and gap to the reference in basis points
    And every figure resolves to an observation with endpoint, pointer, retrieval time and digest

  @SC-019-02
  Scenario: Issuer controls are explained, not flagged as a rug
    Given a wrapper mint with permanent delegate, pausable and scaled UI amount extensions
    When the safety section is built
    Then each control is listed with what the issuer can do and the source mint account
    And a paused mint or a multiplier other than 1 is called out above the price table

  @SC-019-03
  Scenario: No underlying price is available
    Given CoinGecko returns no underlying price for the stock, or the plan denies the endpoint
    When the gap is computed
    Then the brief uses the aggregated tokenized price, labels it as not the share price and records the coverage

  @SC-019-04
  Scenario: A stock with no Solana wrapper
    Given an RWA record with no Solana address
    When the brief is requested
    Then no specialist is charged and the researcher is told which chains the stock exists on
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Confirm scenarios and the first stock; claim.
- [ ] **Design** · Record the field mapping, reference-price fallback and Token-2022 parsing, with failure cases.
- [ ] **Build** · Fixture-first pack and tests; map each scenario ID to a test.
- [ ] **Review** · Re-read the diff; run missing-field, denied-plan and paused-mint fixtures.
- [ ] **Deploy** · No deployment needed for the CLI; provider exposure follows the provider owner.
- [ ] **Verify** · One live run from the owner's Mac with the Analyst key, brief and evidence attached; confirm Solana addresses appear in `/rwas/{id}` and whether stocks have an underlying price.

## Research · 5 December 2026
[CoinGecko changelog](https://docs.coingecko.com/changelog) (RWA endpoints 27 Aug, derivatives underlyings 13 Nov, `rwa_stock` pool preset 19 Oct) · [/rwas/{id} reference](https://docs.coingecko.com/reference/rwas-id) · [derivatives underlyings](https://docs.coingecko.com/reference/derivatives-underlyings) · [xStocks token extensions](https://solana.com/news/case-study-xstocks) · [tokens.xyz Assets API](https://tokens.solana.com/assets-api) lists Tesla as TSLAx, Backpack TSLA and TSLAon on Solana. Not yet verified live: whether `/rwas/{id}` lists Solana mints and whether stocks have an underlying price.

## Status
Readiness: Ready — owner chose this on 5 Dec 2026; scenarios await confirmation.

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)


---
_Generated by [Claude Code](https://claude.ai/code)_
