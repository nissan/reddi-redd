# Privacy notice · Reddi-REDD (draft)

Draft for owner review, 5 Dec 2026. Not legal advice. Publish at `<app host>/privacy`. Check every **[confirm]** against the shipped app.

Reddi-REDD is a Redditech app built on Reddi Agent Protocol. The [RAP Privacy notice](https://app.agent-protocol.reddi.tech/privacy) (version 1.1, 26 November 2026) covers Budgets, wallet sign-in, payments, receipts, alerts and visit counts. This notice adds what Reddi-REDD handles itself.

**What Reddi-REDD keeps**
- The token mint you confirm, the quote, the specialist calls and their receipts, and the brief, so you can audit and reopen a result. These are kept for **[confirm, e.g. 12 months, matching RAP]**.
- Specialist provider state needed for payment: replay, settlement and pending-payout records. These are stored in Reddi-REDD's own Supabase database in Singapore. An answer is held for at most ten minutes while its settlement lands.

**Who else handles data for Reddi-REDD**
- **CoinGecko** receives token and pool identifiers to fetch market data. It receives no personal information.
- **AI model providers via OpenRouter** receive the token data and prompts needed to write the brief. They do not receive your wallet address or email **[confirm]**.
- **Vercel** hosts the app and its specialist endpoints.

**Your choices.** To ask what we hold about your wallet, or to have us delete Reddi-REDD's off-chain records for it, write to hello@reddi.tech. Anything on Solana cannot be deleted.

Last updated: **[date of publication]**
