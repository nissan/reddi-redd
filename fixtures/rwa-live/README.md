# Live captures, 5 Dec 2026 (read-only)

Real public responses captured on the owner's Mac for issues #27 and #29. Nothing was paid or signed and no key is included.

- `mint-*.json`: Solana mainnet-beta `getAccountInfo` (jsonParsed) for Tesla xStock (TSLAx) and Tesla Ondo (TSLAon).
- `rwa-tesla-excerpt.json`: CoinGecko `/rwas/tesla?tokens=true&tokenized_market_data=true&perps_market_data=true`, retrieved 2026-12-05 (last_updated 04:38:10Z), cut to the first two of 13 tokens and a subset of `tokenized_market_data` fields. Not byte-identical to the response.
- `x402-payment-required-onchain-tslax.json`: decoded `payment-required` header from an unpaid request to `/api/v3/x402/onchain/simple/networks/solana/token_price/<TSLAx>` (the `extensions.bazaar` block is omitted).

Still to capture with the Analyst key: onchain prices and reserves per mint, `/derivatives/underlyings?rwa_ids=tesla`, and `/rwas/tesla/market_chart`.
