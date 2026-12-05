# dApp Store listing draft · Reddi-REDD

Draft for owner review, 5 Dec 2026. Outcome: [#23](https://github.com/nissan/reddi-redd/issues/23). Items marked **[confirm]** need Nissan's answer before submission.

## Publisher and app identity

| Field | Value | Source |
|---|---|---|
| Publisher | Redditech (organisation), KYB verified 5 Oct 2026 | Publisher Portal, read 5 Dec 2026 |
| Publisher website | https://reddi.tech | Publisher Portal |
| Publisher wallet | A new wallet used only for publishing (Nissan, 5 Dec 2026), not the `h9is` Squads signer. Private key in 1Password; about 0.05 SOL for the App NFT mint and releases. Connect it in the portal before adding the dApp; it is then bound to every future release Address `DHWssJms8Hr18EPRDS6S2pVMtw61ZeWq2ZSYEQMDy4pi` (1Password "Solana Mobile Dev Wallet"; key verified to match, 5 Dec 2026) | Decision card, 5 Dec 2026 |
| Package name | `tech.reddi.redd` (permanent) | [#22 decision](https://github.com/nissan/reddi-redd/issues/22#issuecomment-7429710409) |
| App name | Reddi-REDD | |
| Category | Finance (alternatives: Tools, AI) **[confirm]** | |
| Support email | hello@reddi.tech | Nissan, 5 Dec 2026 |
| App website | A Reddi-REDD page on the Vercel-hosted web app **[confirm final URL]** | Nissan, 5 Dec 2026 |
| Terms | `<app host>/terms`: a short Reddi-REDD page that adopts the RAP Terms of use and adds research-not-advice, devnet and CoinGecko terms ([terms.md](terms.md)) | RAP terms v1.1 read 5 Dec 2026 |
| Privacy | `<app host>/privacy`: adopts the RAP Privacy notice and adds Reddi-REDD's own data, CoinGecko, OpenRouter and its Supabase project ([privacy.md](privacy.md)) | RAP privacy v1.1 read 5 Dec 2026 |

## Short description (≤ 80 characters)
Receipted due diligence on Solana tokens, paid from one capped USDC Budget.

## Long description
Reddi-REDD turns a Solana token into a research brief you can check line by line.

Confirm the exact mint, see the price before anything runs, and let three specialist agents (Market, Liquidity and Safety) work from one capped RAP Budget. Every market figure links to the CoinGecko or GeckoTerminal observation it came from, and every specialist charge has a signed receipt you can match against the Solana explorer. Unused funds stay in your Budget, which you close in RAP.

This release runs on Solana devnet with test USDC. It pays for no real inference and moves no real funds. Market data is live CoinGecko data for real Solana assets.

Reddi-REDD provides research, not investment advice.

Data provided by CoinGecko.

## What's new (first release)
First release: confirm a Solana mint, accept a quote, and receive a cited brief with signed devnet receipts.

## Review notes
- The app runs on **Solana devnet**. No real funds are needed.
- To test: install Phantom or Solflare, switch it to devnet, open Reddi-REDD and tap Connect. **[confirm the reviewer path: a pre-funded devnet Budget key supplied here, or a faucet link plus the 1 USDC minimum Budget]**
- Sample asset: **[confirm a well-known mint with live data]**. Confirm it on the mapping screen, accept the quote, and the brief appears with receipt links.
- Links to explorers, RAP and project websites open in the system browser by design.

## Assets checklist
- [ ] Icon, 512×512 PNG with a solid background (no transparency)
- [ ] Banner, 1200×600
- [ ] 4–8 phone screenshots: mapping confirmation, quote, specialists working, brief with citations, receipt detail, Budget close
- [ ] Signed release APK from #22, `arm64-v8a`, application ID `tech.reddi.redd`
