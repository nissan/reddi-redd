# Hosted ten-token reliability test: 2026-12-08

Scenario SC-028-05 (issue nissan/reddi-redd#59). These runs were made against https://reddi-redd-web.vercel.app (production deployment `dpl_FkUeWVo8GUH6faRUqakGdQcLpdMG`, `main` f622e1d) with plain HTTP from Nissan's Mac, one at a time, in live mode, between 08:19 and 08:52 UTC. The app paid in devnet test USDC from its demo wallet.

Method: `GET /api/resolve?mode=live&q=<symbol>`, then the first exact symbol match (case-insensitive), preferring listed coins and then the most pools. Next came `POST /api/runs`, polled every 10 s. A brief counts as **complete** when the status is `done`, no `findings.checked` has `failed: true`, and `summary.checked` is `ok`. **Retries fired** means a role that had two `specialist.request` events (the retry added in PR 64).

| # | Token | Mint | Run id | Status | Complete | Charged USDC | Seconds | Retries fired | Why incomplete / notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | BONK | DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 | 9dfdb922-6608-4a77-9131-0202079df9ac | done | yes | 0.001707 | 278.0 | none | |
| 2 | WIF | 21AErpiB8uSb94oQKRcwuHqyHF93njAxBSbdUrpupump | 74688ffa-a885-487e-bf82-b9ef47a416fa | done | yes | 0.002468 | 239.8 | liquidity ×2 | the retry recovered |
| 3 | POPCAT | 7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr | b566d3c8-f8a1-4a31-be6a-1f55d2d0e43c | done | yes | 0.001491 | 151.0 | none | |
| 4 | USDC | (none) | (not started) | no-candidate | no | 0 | n/a | n/a | `/api/resolve?q=USDC` returned 18 look-alikes (syrupUSDC, USDC-ERC20, ...) and not the real USDC: quote assets were always filtered out of name search. Fixed in the follow-up PR; the mint path already worked (probe below). |
| 4b | USDC (tester error) | mistyped mint, 404 on GeckoTerminal | 61f2bef1-ea9a-4b50-9545-414509cba55f | failed | n/a | 0 | 0.3 | none | The tester mistyped the mint. The run failed correctly with "the confirmed mint no longer resolves"; not evidence against USDC. |
| 5 | PYUSD | 2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo | b34a7606-4905-4d16-9547-2b9d483fa9a5 | done | yes | 0.002196 | 255.0 | safety ×2 | the retry recovered |
| 6 | TSLAx | XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB | 5bded892-83bd-4df4-a686-c1ef87c65ff8 | done | yes | 0.001446 | 141.0 | none | |
| 7 | JTO | jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL | 7481cc35-fbf9-44e5-875d-46bf592c723a | done | no | 0.001771 | 210.1 | none | summary withheld: "number 10 is not allowed in the summary" |
| 8 | PYTH | HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3 | 544cd2ec-3a3f-47fc-a05f-f5fa834699f8 | done | yes | 0.001688 | 250.1 | none | checker caught 1 finding each in market and liquidity ("number 0.25 in text has no cited evidence") |
| 9 | RAY | 4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R | eaefa2ce-d1cf-46d3-a477-6e68c919850b | done | yes | 0.001967 | 194.7 | none | |
| 10 | UBF (new launch) | vekxMm79kni46RD2j7mxKKqMcxSdvVops9xGauHpump | b01a6ad0-033d-4e71-a13d-b1e54b032282 | done | no | 0.001830 | 204.9 | none | summary withheld: the composer wrote 10 raw numbers instead of [ID] citations |

The new launch was UBF, from GeckoTerminal `trending_pools?duration=1h`: its UBF/SOL pumpswap pool was created 2026-12-07T15:45:22Z (about 0.7 days old), reserve about $2.75M. `/api/resolve?q=UBF` returns more than 10 unlisted UBF mints, so the trending pool's mint was passed directly.

## Totals

- Complete: **7 of 10** (BONK, WIF, POPCAT, PYUSD, TSLAx, PYTH, RAY). Before this change the hosted app had 1 complete brief out of 2.
- Incomplete: USDC (search gap, fixed), JTO and UBF (summary withheld for raw numbers; the summary rule changes in #58, PR 67).
- No `findings.checked` had `failed: true`. The retry fired twice (WIF liquidity, PYUSD safety) and both briefs completed.
- Charged 0.001446–0.002468 USDC per brief, 0.016564 USDC in total. Duration 141–278 s.

## Gallery after the runs (`GET /api/runs` examples)

Raydium (RAY) `eaefa2ce…`, Pyth Network (PYTH) `544cd2ec…`, Tesla xStock (TSLAx) `5bded892…`, PayPal USD (PYUSD) `b34a7606…`.

## Probe on the real USDC mint (08:55 UTC, read only)

- `/api/resolve?mode=live&q=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`: HTTP 200, one candidate USD Coin (USDC), 20 pools, listed.
- `/api/quote` for the same mint: HTTP 200; plan market, liquidity, safety, safety_deep (mint and freeze authority live), composer. Every sampled pool has USDC as the quote token (e.g. MONERO/USDC), which makes a weak liquidity sample for a stablecoin.
