# Reddi-REDD

**A Solana research agent that shows which numbers it withheld and why.**

**[Watch the demo (2:58)](https://youtu.be/ttNs38QKrlE)** with English captions.
Short on time? [Why it exists, in one minute](https://youtu.be/Qc3SbllBL8s).

[Inspect the POPCAT claim from the opening](https://reddi-redd-web.vercel.app/runs/c28c7c02-d5fb-4bd4-8175-d24adcc54039).
Under **Liquidity**, choose **Go deeper** and find **Paid follow-up 1**. The agent assigned
$161.34 to POPCAT / GOAT. That reserve belonged to DREAM / POPCAT. POPCAT / GOAT held
$416.20, so the checker withheld the claim.

Confirm a mint to get a brief on a token or tokenized stock. The checker compares numeric claims with
cited observations, allowing for rounding. It also checks explicit dollars, percentages and common
price, volume and market-cap labels. It cannot verify every interpretation in free text. Specialist
payments through Reddi Agent Protocol (RAP) are optional.

- **Live app:** [reddi-redd-web.vercel.app](https://reddi-redd-web.vercel.app). Open a finished brief from the gallery in one tap, or type a token (try `JUP`), confirm the mint, accept the plan and watch the agents work. Live runs use live CoinGecko data for Solana mainnet tokens and are paid in devnet test USDC from our demo wallet, so they cost you nothing.
- **Ride the beam:** [replay the Jupiter run](https://reddi-redd-web.vercel.app/runs/63dfc3d9-8128-4c23-b9bc-3911e0986093) to follow the agent handoffs, CoinGecko calls and Solana devnet activity through to the assembled report. Replay spends nothing.

AI Agents track entry for the CoinGecko Long Tail hackathon, submitted 13 December 2026 ([what was submitted](docs/SUBMISSION.md)). The hackathon has ended and the project is parked: the hosted app and saved runs stay as they were at submission, and [the handoff](handoff/START-HERE.md) says how to pick it up.

## Verify the Jupiter receipts from the video

1. [Open the 10 December Jupiter brief](https://reddi-redd-web.vercel.app/runs/63dfc3d9-8128-4c23-b9bc-3911e0986093) shown at **2:10–2:32**. No wallet, API key, installation or new payment is needed.
2. Scroll to **Payment trace** and select **Verify in this browser** on each of the four rows. Look for **Signature valid**, the same budget `hy81…Vzii` and a signed charge matching the **Charged** column.
3. Check the **Specialists total** against these four charges in Solana devnet test USDC.

   | Agent | Market | Liquidity | Safety | Composer | Total |
   | --- | ---: | ---: | ---: | ---: | ---: |
   | Test USDC | 0.001045 | 0.000903 | 0.000992 | 0.000426 | **0.003366** |

4. Select **opened** and **closed** above the table to inspect the budget transactions in Solana Explorer. The signatures authenticate the individual receipts. Explorer shows the budget opening and closing on devnet.

| Agents at work (slowed replay available) | Checked brief | Payments and evidence | Plan and price first |
| --- | --- | --- | --- |
| ![Agent flow](docs/screenshots/01-agent-flow.jpg) | ![Brief](docs/screenshots/02-brief.jpg) | ![Payments and evidence](docs/screenshots/03-payments-evidence.jpg) | ![Plan and quote](docs/screenshots/04-plan-quote.jpg) |

Screenshots: paid devnet run on Jupiter (JUP), 6 Dec 2026, live CoinGecko data. Every `[M2]`-style tag in the brief links a sentence to the CoinGecko response it came from.

## Run it

Node 20 or newer. No keys are needed for the fixture demo or the local web app's synthetic mode.

```bash
npm install
npm run dev                                # web app on http://localhost:3000 (synthetic mode without keys)
npm run demo                               # CLI: search "ACME", confirm candidate 1, print a cited brief (synthetic)
npm run demo -- --query ACME               # lists two "ACME" mints and stops: you must confirm one
npm run demo -- --query ACME --select 2    # the mint-only token with a live mint authority (planner adds a deep Safety pass)
npm run demo -- --query nothingburger      # no match: asks for a mint, hires nobody
npm run demo -- --stock acme-corp          # tokenized stock brief: every Solana wrapper vs the share (synthetic)
npm run verify -- fixtures/runs/2026-12-06-jup-devnet.json   # check a real paid run's receipts, no keys needed
npm test
```

With a CoinGecko key, copy `.env.example` to `.env`, set `COINGECKO_API_KEY` and `COINGECKO_PLAN`, and add `--live` with a real `--query`, `--mint` or `--stock` (for example `--stock tesla`). The web app's live paid mode needs the variables listed at the end of `.env.example`.

Fixture runs are labelled **synthetic** in every citation. They prove the pipeline, not any market fact.

## Let another agent call it

The agent also runs with no person in the loop. Hand it an exact mint and it plans, hires, checks and answers on its own, within a spending cap and the daily run limit. A name never starts a run, because names collide.

- **One link:** `https://reddi-redd-web.vercel.app/?mint=<mint>&auto=1` starts the run with no clicks when the quote is under the unattended cap (0.01 USDC by default).
- **HTTP:** `POST /api/brief` with `{"mint": "<mint>"}` returns the brief as JSON: findings with citations, withheld items with reasons, the planner's decisions and the charges with receipts.
- **MCP:** add `https://reddi-redd-web.vercel.app/api/mcp` as a remote HTTP server to get the `find_token` and `due_diligence_brief` tools.

See [docs/API.md](docs/API.md) for the fields, error codes and limits.

**Check my wallet.** Connect a wallet (optional), or pick the synthetic mode's sample wallet. The agent reads the wallet's token holdings on Solana mainnet, read-only and with nothing to sign. It keeps the holdings CoinGecko has pools for, ranks them by a CoinGecko safety baseline (live mint or freeze authority, top-ten concentration, GeckoTerminal score) and suggests the riskiest to brief first. The address is not stored.

**Brief visuals.** When a run finishes, an A2UI step composes the brief's pictures from the same catalog: headline market tiles, pool reserves as bars, holder concentration, mint and freeze authority checks and the GeckoTerminal score as a gauge, placed before "In short" and at the top of each answer. A free model picks the layout when one is configured; the server validates it against the catalog and the brief's data and falls back to fixed rules. The step runs after the brief is stored, so the reader sees the rule layout at once and the model's layout replaces it when it is ready (free models can take over a minute). Every figure is a binding to a cited observation, and the layout is stored with the run.

**Ask the brief.** A finished brief has an "Ask the brief" button. Ask a question ("Why is safety marked caution?") and the concierge answers with interface, not just text: it picks components from a small due-diligence catalog (verdict card, figure tiles, citation list, observation panel, payment steps, cost summary) and sends them as [A2UI 1.0](https://a2ui.org) messages. Components never carry figures. They point into a data model built on the server from the stored brief, so every number on screen is a cited observation or a receipt. Prose is checked by the same claim rules as the brief, and anything that fails the catalog or claim checks falls back to a rule-based answer, labelled as such. The model is a free OpenRouter model (`OPENROUTER_API_KEY`, `REDD_CONCIERGE_MODEL`); without a key every answer is rule-based. The catalog is served at `/a2ui/catalog/v1.json` and each answer's raw A2UI messages can be opened under the answer.

## How CoinGecko API is used

The orchestrator, not the specialists, calls CoinGecko, so every figure can be checked against its source:

| Step | Endpoint |
|---|---|
| Find candidates for a name | `/onchain/search/pools` (network `solana`) |
| Anchor the confirmed mint | `/onchain/networks/solana/tokens/{mint}/pools` |
| Listed-coin join (optional) | `/coins/solana/contract/{mint}`, `/coins/markets` |
| Safety baseline | `/onchain/networks/solana/tokens/{mint}/info` |
| Deep Safety pass (Analyst) | `/onchain/networks/solana/tokens/{mint}/top_holders` |
| Tokenized stock: the RWA and its Solana wrappers | `/rwas/{id}` (with `tokens`, `tokenized_market_data`), `/rwas/{id}/market_chart` |
| Tokenized stock: the real share price | `/derivatives/underlyings` (`underlying_type=rwa`) |
| Tokenized stock: each wrapper's on-chain price and reserve | `/onchain/simple/networks/solana/token_price/{mints}` |

Each figure becomes an observation with its endpoint, JSON pointer, retrieval time and response digest. A deterministic claim checker withholds any sentence whose numbers don't match the cited observation's value, unit and mint. Missing, explicitly null and plan-restricted fields are reported as such and never inferred.

The tokenized stock brief (`--stock`) compares every Solana wrapper of a stock that CoinGecko lists (for Tesla: xStocks, Ondo and others) on peg gap to the real share, pool reserve and issuer controls. With `--x402` it buys the x402-served endpoints per call in mainnet USDC instead of using the API key, and each paid figure cites its settlement transaction ([recorded Tesla run](fixtures/rwa-live/brief-tesla-x402.md)).

Attribution: the web app footer and every brief name CoinGecko as the data source.

### Independent cross-check of the CoinGecko figures

The claim checker proves a sentence repeats CoinGecko faithfully; it cannot prove CoinGecko is right. So before the specialists answer, the Researcher recomputes each figure it can from free, keyless sources and returns, with each specialist's section, the drift and an agreement flag per figure (`aligned`, `drift`, `conflict` or `unverified`, against per-metric tolerances in [`src/verify/crosscheck.ts`](src/verify/crosscheck.ts)). CoinGecko stays the figure the brief reports.

| Specialist | CoinGecko figure | Independent method |
|---|---|---|
| Market | price | Jupiter Price API v3 (Pyth Hermes only if `PYTH_API_KEY` is set: Hermes has refused keyless prices since 26 Aug 2026, so it is off by default) |
| Market | 24h change | Jupiter v3 |
| Market | total supply | Solana RPC `getTokenSupply` |
| Market | FDV | Jupiter price × on-chain supply |
| Market | market cap | DexScreener (a sanity check: circulating supply has no on-chain truth) |
| Market | circulating supply | Jupiter Tokens API v2 `circSupply` (each provider decides which wallets are locked, so the band is wide) |
| Market | 24h volume | Sum of DexScreener pairs (a lower bound: off-chain venues excluded) |
| Market, Liquidity | pool price, change, reserve, volume, buys, sells | The same pool on DexScreener (`token-pairs/v1`, up to 30 pools per token) |
| Safety | mint and freeze authority | The mint account over Solana RPC |
| Safety | top-10 and largest holder share | Solana RPC `getTokenLargestAccounts` ÷ supply (token accounts, not owners; set `REDD_MAINNET_RPC_URL` to a keyed RPC, the public one rate-limits this call) |
| Safety | holder count | Jupiter Tokens API v2 `holderCount` |
| — | max supply, GT score | No free method: listed as `unverified` |

Each independent value and each drift is its own cited observation, appended after CoinGecko's so evidence IDs keep their meaning. A passed finding that cites a conflicting figure, or a figure derived from one, is marked low confidence (drift: medium) and still shown; the Composer sees the marks. A source that fails or times out (6 s; 20 s for the holder scan) leaves the figure `unverified` and never blocks the brief. `JUPITER_API_KEY` is optional and only raises Jupiter's rate limit (both Jupiter APIs answered keyless on 10 Dec).

## How Solana is used

- **The subject.** Every brief is about a Solana asset: a mint and its pools on Solana mainnet, read through CoinGecko's on-chain endpoints. That, the CoinGecko evidence and the claim checker are the hackathon project.
- **Mint accounts.** For tokenized stocks the brief reads each wrapper's mint over Solana RPC and explains its Token-2022 issuer controls (permanent delegate, pause switch, scaled UI amount multiplier), which naive safety checks misread as rug signals. A paused wrapper is flagged as unable to settle.
- **Paying for data on Solana.** With `--x402`, CoinGecko data is bought per call in USDC on Solana mainnet under a fixed ceiling, call cap and kill switch; the settlement transaction is recorded in the evidence.
- **Paying the specialists (optional, devnet for judges).** One USDC Budget on Solana pays the four specialist agents, with signed receipts anyone can check. See the next section.
- **Wallet connect.** On Android Chrome the web app can connect a wallet through Mobile Wallet Adapter (Wallet Standard on desktop) and shows its devnet address. It signs nothing; runs stay paid by the demo wallet.

## How the specialists are paid (Reddi Agent Protocol, auxiliary)

Reddi-REDD is not a Reddi Agent Protocol project. RAP is a pre-existing payment rail it uses so that hiring specialist agents is bounded and auditable. Without it, `npm run demo` runs the same pipeline (CoinGecko evidence, specialists, claim checker, brief) with no wallet, Budget or payment.

When a run is paid (devnet for judges), the flow is:

1. **Quote.** Each specialist (Market, Liquidity, Safety, Composer) is a model behind a RAP provider endpoint. An unpaid request returns HTTP 402 with its wallet and per-token rates, so the price is known before anything is spent.
2. **Budget.** The researcher's wallet opens one USDC Budget: an on-chain escrow that only the four specialist wallets may draw from, with a hard total cap. A fresh, single-use spender key is generated for the run. The researcher's own key signs only the open and the close.
3. **Calls.** Each specialist call is signed by the spender. On its first call a provider reserves a slice of the Budget; it can never charge more than that slice.
4. **Receipts.** Every answer comes with a receipt signed by the provider's wallet. It states the tokens used, the cost and the hashes of the exact request and response, and names this Budget. Reddi-REDD checks the receipt before using the answer, and the brief's Payments section lists each charge.
5. **Close.** The researcher closes the Budget. Anything not reserved returns to them at once; the rest returns after a short dispute window.

What this secures: specialists are paid only for work they returned, at the rate they published, from a capped Budget the researcher controls, with a signed record of every charge. What it does not do: it doesn't judge the answers. That is the claim checker's job, and a withheld sentence is still paid for, because the work was done.

### Check a paid run's payments yourself

The CLI example below uses a separate 6 December recording. For the video’s 0.003366 test USDC total, [verify the 10 December receipts in your browser](#verify-the-jupiter-receipts-from-the-video).

A paid run can be recorded (`npm run demo -- ... --rap <providers> --record run.json`): the brief, each provider's published wallet and token rates, the Budget, and for every paid call the exact request and response bytes and the provider's signed receipt. The recording holds public addresses and signatures only, never a key. Anyone can check it with no keys, no funds and no `.env`: `fixtures/runs/2026-12-06-jup-devnet.json` is a real paid devnet brief on Jupiter (JUP), four specialists charged 0.001438 USDC from Budget [`9SR8Mt…8hRsq`](https://explorer.solana.com/address/9SR8MtJ2gchCFPXtuyCpVUsmrgHBETHXoziQEfB8hRsq?cluster=devnet).

```bash
npm run verify -- fixtures/runs/2026-12-06-jup-devnet.json            # signatures, hashes, charges, the brief's Payments section
npm run verify -- fixtures/runs/2026-12-06-jup-devnet.json --online   # also: Budget open/close transactions and provider registrations, on public RPC
```

For each receipt it checks the provider's signature against its published wallet, that the receipt hashes the recorded request and response, that it names the recorded Budget and payer, that each provider's receipts form one unbroken chain, and that the charge equals the stated tokens at the provider's published rates (rounded up to a whole micro-USDC). The brief's Payments record and Markdown must state the same figures. It prints one line per receipt and a total, and exits non-zero on any failure.

## Built during the hackathon

This repository was created on 4 December 2026. Everything in `app/`, `components/`, `lib/`, `src/`, `providers/`, `fixtures/` and `test/` is new: the CoinGecko evidence packs and claim checker, the four specialist providers, the tokenized stock brief, x402 data payments, the keyless run verifier and the judge web app with its animated flow and slowed replay. Reddi Agent Protocol (the payment rail) is a pre-existing dependency.

## Delivery

Work is planned and tracked as GitHub issues ([tracker #1](https://github.com/nissan/reddi-redd/issues/1)), with decisions in [docs/DECISIONS.md](docs/DECISIONS.md) and the contract in [AGENTS.md](AGENTS.md). Agents resuming work start at `handoff/START-HERE.md` and check the delivery records with `python3 -B scripts/check.py`.

Market data provided by [CoinGecko](https://www.coingecko.com/en/api). Not investment advice.

## Licence

MIT. See [LICENSE](LICENSE).
