# Demo, blog and social collateral

Keep everything that could go into the ≤3 min demo video, the 2–4 submission screenshots, or a later blog or social post here or link it from here. Add a line for each new item: date (Sydney), what it shows, evidence class (synthetic, devnet, mainnet, live data), and where it lives.

## Captured so far (5 Dec 2026)

| What | Evidence class | Where |
|---|---|---|
| Tesla wrapper brief: four Solana mints, peg gaps, issuer controls | Live CoinGecko + mainnet mint reads | `fixtures/rwa-live/brief-tesla.md`, `.json` |
| Same brief with CoinGecko paid over x402 on Solana | Mainnet payment, 0.005 USDC | `fixtures/rwa-live/brief-tesla-x402.md`, tx `FTZQyxARaQvE3SMqRRDXuophDGyp1eZMJ48aEVYos1maXL3aFxTNELh5CNgmP6y4VqayoEnxCsYiEaSBBmhxfW8` |
| NVIDIA brief (thin Ondo pool caught by the liquidity guard) | Live data | `fixtures/rwa-live/brief-nvidia.md` |
| Run log of the live briefs | Live data | `fixtures/rwa-live/brief-runs.log` |
| Raw CoinGecko responses behind the Tesla brief | Live data | `fixtures/rwa-live/raw/` |
| First paid devnet brief: one Budget paying three providers, receipts verified | Devnet | [Budget on explorer](https://explorer.solana.com/address/5GnqbiuMLo1gMX7z74pFc43GpMngmJaW71ZhiLqwjqLi?cluster=devnet), [PR 26](https://github.com/nissan/reddi-redd/pull/26) |
| Decisions and story beats | Mixed, labelled per entry | [Journal](../JOURNAL.md) |

**Not captured yet:** no screenshots, screen recordings or terminal casts exist.

## Demo video kit (7 Dec 2026)

| What | Evidence class | Where |
|---|---|---|
| Scene-by-scene script with voiceover lines and captions | Mixed, captioned per scene | [docs/demo/DEMO-SCRIPT.md](../demo/DEMO-SCRIPT.md) |
| Recorder for silent clips, draft voiceover and rough cut | Fresh paid devnet run + live CoinGecko | `scripts/demo/record-web-demo.mjs`; output on the owner's MacBook in `~/code/reddi-redd-captures/demo/` (video stays out of git) |

## Capture next

1. Terminal recording (asciinema or screen capture) of `npm run demo -- --stock tesla --live` during NYSE hours (closes #28 too).
2. Screenshot of the x402 payment on Solana Explorer next to the brief line that cites it.
3. Paid devnet JUP brief after PR 26, with findings and the per-call charge, plus its receipts and Budget on the explorer.
4. The researcher web app flow (confirm mint, open Budget, read brief) once hosted, and the Android app if #21–#22 land.
5. Screenshot of a Token-2022 tokenized-stock mint showing pause / permanent delegate, for the "naive safety checks misread these" point.

## Rules

- Before saving, check the frame for API keys, RPC URLs with keys, `op` output, keypair paths with contents, Budget keys and browser tabs with private data. Crop or re-record rather than blur.
- Caption each item with its evidence class. A fixture run is never shown as live, and a devnet charge never as mainnet.
- Large media (video) goes to the project files or a shared drive, not into git; link it from this table.

## Final collateral (13 December 2026)

| What | Where |
|---|---|
| Demo video, 2:58, English captions | https://youtu.be/ttNs38QKrlE |
| Pitch video, about one minute | https://youtu.be/Qc3SbllBL8s |
| Entry as submitted | [docs/SUBMISSION.md](../SUBMISSION.md) |
| Build write-up, "Right number, wrong pool" (23 Dec) | https://reddi.tech/blog/right-number-wrong-pool-coingecko-long-tail |
| Video sources, captures and booth projects | The owner's MacBook (`~/code/reddi-redd-captures/`, `~/rap-marketing/`); video stays out of git |
