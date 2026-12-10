# CoinGecko API index

What CoinGecko offers, what our plan allows, and what Reddi-REDD uses it for. Issue #113 (REDD-048).

- **Read from:** [Endpoint overview](https://docs.coingecko.com/reference/endpoint-overview) and [changelog](https://docs.coingecko.com/changelog), 10 Dec 2026. That is 101 REST endpoints (63 CoinGecko, 38 on-chain/GeckoTerminal).
- **Our plan:** Analyst (`COINGECKO_PLAN=pro`, base `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`). The key is in 1Password as "Coingecko Hackathon API Key" and goes only into the Vercel environment, never into the repository or logs. Analyst covers every endpoint here except the five marked **Ent** (Enterprise).
- **Keyless route:** x402 pay-per-call at `/api/v3/x402/...`, $0.005 USDC per request, settled on Base, Solana or Polygon (`src/evidence/x402.ts`). Paying on mainnet needs the owner's approval.
- **Code:** every call goes through `CoinGeckoClient` (`src/evidence/coingecko.ts`), which caches each distinct request once per run and records source, retrieval time and digest for each observation.

Tier key: **All** = every paid plan · **An+** = Analyst and above (we have it) · **Ent** = Enterprise only (we don't).
Use key: **Used** = already called before #113, listed with its caller · **#113** = added by this issue · **Later** = worth adding, not built yet · **No** = not useful for one-mint briefs (reason given).

## CoinGecko (aggregated)

| Endpoint | Tier | Use | Where / why |
|---|---|---|---|
| `/simple/price`, `/simple/token_price/{id}` | All | No | `/coins/markets` and on-chain price give the same figure, plus freshness |
| `/search` | All | Later | name search also returns `rwas` now (18 Nov); asset confirmation uses `/onchain/search/pools` |
| `/coins/list`, `/asset_platforms`, `/token_lists/.../all.json`, `/simple/supported_vs_currencies` | All | No | ID maps; we resolve by mint with `/coins/{platform}/contract/{mint}` |
| `/coins/markets` | All | Used | Market: price, market cap, 24h volume and change (`marketPack`) |
| `/coins/{id}` | All | No | same body as the contract lookup below, which we already fetch. `has_supply_breakdown` lives here |
| `/coins/{id}/contract/{address}` | All | Used | Market: coin ID, supply, FDV, categories (`marketPack`, `supplyAndSector`) |
| `/coins/{id}/tickers` | All | #113 | Market: venue count, busiest venue's volume share and spread, stale or anomalous tickers |
| `/coins/{id}/history` | All | No | a single past date; `market_chart` covers trend |
| `/coins/list/new`, `/coins/top_gainers_losers` | An+ | No | market-wide lists, not about one mint |
| `/coins/{id}/supply_breakdown` | An+ | #113 | Market: non-circulating supply, the largest labelled locked wallet, wallets flagged as anomalies; checks our derived `circulating_share` |
| `/coins/megafilter` (1 Dec) | An+ | No | screens many coins; a brief starts from one mint |
| `/coins/{id}/market_chart` | All | #113 | Market: 30-day trend and volatility for listed coins |
| `/coins/{id}/market_chart/range`, `/coins/{id}/contract/.../market_chart[/range]` | All | No | same series as `market_chart` |
| `/coins/{id}/ohlc` | All | No | `market_chart` already gives daily closes |
| `/coins/{id}/ohlc/range` | An+ | No | as above |
| `/coins/{id}/circulating_supply_chart[/range]`, `/total_supply_chart[/range]` | Ent | No | not on our plan |
| `/coins/categories/list`, `/coins/categories` | All | No | categories come with the contract lookup |
| `/rwas/list` | All | Used | equity lookup (`src/equity/lookup.ts`). Now includes non-tokenized RWAs (18 Nov) |
| `/rwas/markets` | All | No | many RWAs at once; we work on one |
| `/rwas/{id}` | All | Used | equity pack: per-issuer tokens, Solana mints, tokenized market data |
| `/rwas/{id}/tickers` | All | #113 | equity pack: venue count and busiest venue for the stock's tokens |
| `/rwas/{id}/market_chart` | All | Used | equity pack: after-hours drift series (`tokenized_prices`) |
| `/rwas/issuers/list` | All | No | issuer IDs come with `/rwas/{id}` (`issuer_details.id`) |
| `/rwas/issuers/{id}` | All | #113 | equity pack: each wrapper issuer's market cap and 24h volume |
| `/exchanges*` (6 endpoints) | All / An+ | No | exchange-level data, not about the asset |
| `/derivatives`, `/derivatives/exchanges*`, `/derivatives/underlyings/list` | All | No | `/derivatives` filters by `rwa_ids` (20 Nov); underlyings already give the reference price |
| `/derivatives/underlyings` (13 Nov) | An+ | Used | equity pack: underlying reference price for tokenized stocks |
| `/entities/list`, `/{entity}/public_treasury/{coin_id}`, `/public_treasury/*` | All | No | corporate treasuries, mostly BTC and ETH |
| `/nfts*` (7 endpoints) | All / An+ | No | the briefs are about fungible SPL tokens |
| `/search/trending` | All | No | market-wide |
| `/news` | An+ | Used (#111) | post-quantum news filter in the key trace (PR 112) |
| `/insights` | An+ (since 6 Oct) | #113, #111 | Market: latest three insight titles on the coin (sanitised); #111 filters them for post-quantum terms |
| `/global` | All | #113 | Market: `fear_and_greed_index` (28 Oct) as a market backdrop |
| `/global/decentralized_finance_defi`, `/global/market_cap_chart`, `/global/fear_and_greed_chart` | All / An+ | No | backdrop only; `/global` is enough |
| `/exchange_rates` | All | No | USD only |
| `/ping`, `/key` | All | No | ops only (`/key` reports credits used) |

## On-chain (GeckoTerminal), network `solana`

| Endpoint | Tier | Use | Where / why |
|---|---|---|---|
| `/onchain/simple/networks/{net}/token_price/{addresses}` | All | Used | equity pack and holdings: prices of wrapper mints |
| `/onchain/simple/token_price/multi`, `/onchain/tokens/multi` | Ent | No | not on our plan |
| `/onchain/search/pools` | All | Used | asset confirmation: candidate mints for a name or symbol |
| `/onchain/networks`, `/onchain/networks/{net}/dexes` | All | No | static lists |
| `/onchain/networks/{net}/pools/{address}` | All | #113 | Liquidity, deepest pool: `transactions.h24.unique_traders` (6 Dec), `buyers`, `sellers`, `locked_liquidity_percentage` |
| `/onchain/networks/{net}/pools/multi/{addresses}` | All | No | we read one pool (the deepest); the single-pool call above is enough |
| `/onchain/networks/{net}/pools/{pool}/info` | All | No | the token info call covers it |
| `/onchain/networks/{net}/pools`, `/dexes/{dex}/pools` | All | No | network-wide top pools |
| `/onchain/networks/{net}/tokens/{address}/pools` | All | Used | Market and Liquidity: pool price, reserves, 24h volume, buys and sells |
| `/onchain/pools/megafilter` | An+ | No | screens many pools; `quote_token_preset=rwa_stock` (19 Oct) is a later idea for GapWatch |
| `/onchain/networks/[{net}/]new_pools`, `/trending_pools`, `/onchain/pools/trending_search` | All / An+ | No | discovery lists |
| `/onchain/networks/{net}/tokens/{address}` | All | #113 | Market: aggregate on-chain `price_usd`, `fdv_usd`, `market_cap_usd`, `volume_usd.h24`. Liquidity: `total_reserve_in_usd`. The price checks the deepest-pool price; the total reserve is shown on its own, not compared with our sum |
| `/onchain/networks/{net}/tokens/multi/{addresses}` | All | Later | could batch the holdings baseline |
| `/onchain/networks/{net}/tokens/{address}/info` | All | Used (more in #113) | Safety: authorities, holder count, top 10, GT score. #113 also reads `is_honeypot` (a deep-pass trigger and a holdings flag), `developer_holding_percentage`, `gt_score_details.*`, `holders.distribution_percentage.11_20` / `21_40`, `gt_verified`, `is_nsfw`, `launchpad_details.*` from the same response |
| `/onchain/tokens/info_recently_updated` | All | No | feed, not per mint |
| `/onchain/networks/{net}/pools/{pool}/ohlcv/{tf}` | All | No | the coin `market_chart` covers listed coins |
| `/onchain/networks/{net}/tokens/{address}/ohlcv/{tf}` | An+ | #113 | Market: 30-day daily trend for mints CoinGecko doesn't list |
| `/onchain/networks/{net}/pools/{pool}/trades`, `/onchain/networks/{net}/pools/{pool}/trades/range` | All / An+ | No | the token-level trades below are the better sample |
| `/onchain/networks/{net}/pools/{pool}/liquidity_events` (16 Oct) | An+ | #113 | Liquidity: removals of $10k or more in the last 7 days. Covers PumpSwap and Meteora DAMM v2 pools only (others give 400), so we use the first such pool, else the deepest |
| `/onchain/networks/{net}/tokens/{address}/trades` | An+ | #113 | Liquidity: share of the last day's sampled volume flagged `is_anomalous` (20 Oct), a wash-trading signal |
| `/onchain/networks/{net}/tokens/{address}/trades/range` | An+ | No | the last day is enough for a brief |
| `/onchain/networks/{net}/tokens/{address}/top_traders` | An+ | #113 | Liquidity: the top trader's realised profit, and how many of the top ten still hold |
| `/onchain/wallets/{address}/balances` (Solana since 1 Dec) | An+ | #113 | holdings check: CoinGecko's balances against the RPC read |
| `/onchain/networks/{net}/wallets/{address}/transfers` | An+ | No | history is not needed to rank holdings |
| `/onchain/networks/{net}/wallets/{address}/trades`, `/onchain/wallets/{address}/pnl` | An+ | No | a wallet's own history; not needed for a token brief |
| `/onchain/networks/{net}/tokens/{address}/top_holders` | An+ | Used | Safety (deep pass): largest holder share |
| `/onchain/networks/{net}/tokens/{address}/holders_chart` | An+ | #113 | Safety: holder count trend (7 days) |
| `/onchain/categories`, `/onchain/categories/{id}/pools` | An+ | No | sector screens |

Not REST, so out of scope for briefs: webhooks (`cg.news.published`, `cg.insight.published`, price moves, listings) and WebSocket channels (`OnchainPoolStats`, `OnchainNewToken`, and others). They suit GapWatch alerts more than a one-off brief.

## Where CoinGecko is the check on our own work

The Researcher computes some figures itself or reads them from the chain. #113 adds CoinGecko next to those. It is graded with the #99 tolerances and confidence rules (`aligned` / `drift` / `conflict` / `unverified`), so a disagreement lowers confidence and never hides a figure.

| Our figure | How we get it | CoinGecko check | Status |
|---|---|---|---|
| Mint and freeze authority | RPC mint account (#58) | token info authorities | already compared (#99) |
| Total supply, top-10 share | RPC `getTokenSupply`, `getTokenLargestAccounts` | contract supply, token info top 10 | already compared (#99) |
| Tokenized-stock per-share price | mint `scaledUiAmount` multiplier × on-chain price | `/derivatives/underlyings` | already compared (#28) |
| Summed reserve of returned pools | our sum | token `total_reserve_in_usd` | Dropped 10 Dec: the 21-token production re-run put the two between -63% and +17,214% apart, so they measure different things |
| Circulating share | contract circulating ÷ total | `supply_breakdown` | #113 |
| Deepest-pool price | pool attributes | token aggregate `price_usd` | #113 |
| Wallet holdings | RPC `getTokenAccountsByOwner` | wallet `balances` | #113 (0.5% / 5% bands) |
| Control-key trace | RPC (#111) | `/news`, `/insights`, coin links | in PR 112 |

## Changelog items to watch (Sep to Dec 2026)

- 6 Dec: pool `transactions.{tf}.unique_traders`. WebSocket `OnchainNewToken`.
- 1 Dec: wallet balances and transfers for Solana. `/coins/megafilter`. Holder data dropped on 16 networks (Solana not affected).
- 18 to 20 Nov: RWAs in `/search`, non-tokenized RWAs, `/derivatives` filters and pagination, OnchainTrade `txf` and `bn`.
- 13 Nov: `/derivatives/underlyings`.
- 28 Oct: fear and greed in `/global` and as a chart.
- 20 Oct: `is_nsfw` in token info. `include_anomalous` / `is_anomalous` on trades.
- 16 to 19 Oct: `liquidity_events`. Megafilter `quote_token_preset=rwa_stock`.
- 6 Oct: `/insights` opened to Analyst.
- 28 Aug: `/coins/{id}` stopped returning `community_data` and `developer_data`.
