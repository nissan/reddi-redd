# What was submitted

Reddi-REDD was entered in the **AI Agents** track of the CoinGecko Long Tail hackathon on Superteam Earn.
The form was submitted on 13 December 2026 at 7:29 pm Sydney (08:29 UTC). The deadline was
15 December 2026 23:59 UTC. This page records the entry as submitted so the repository holds it
after the working documents are gone. The result of the judging is not recorded here.

| Field | Value |
|---|---|
| Link to the submission | https://reddi-redd-web.vercel.app/ |
| Public repository | https://github.com/nissan/reddi-redd |
| Demo video (2:58) | https://youtu.be/ttNs38QKrlE |
| Pitch video (about one minute) | https://youtu.be/Qc3SbllBL8s |
| Post on X | https://x.com/redditech/status/2132007754739175898 |
| Team X handle | @redditech |
| Revision judged | `main` at `a039f3b` (live on Vercel project `reddi-redd-web`) |

**One-line pitch.** Reddi-REDD: a Solana research agent that checks its own team's numbers against
CoinGecko and shows you what it withheld and why.

## Saved runs the entry points at

| Run | What it shows |
|---|---|
| [POPCAT](https://reddi-redd-web.vercel.app/runs/c28c7c02-d5fb-4bd4-8175-d24adcc54039) | The wrong-pool catch: Liquidity, Go deeper, Paid follow-up 1. $161.34 was assigned to POPCAT / GOAT; it belonged to DREAM / POPCAT, and POPCAT / GOAT held $416.20. |
| [Jupiter](https://reddi-redd-web.vercel.app/runs/63dfc3d9-8128-4c23-b9bc-3911e0986093) | Four receipts that verify in the browser against budget `hy81…Vzii`; 0.003366 devnet test USDC in total. Also the "Ride the beam" replay. |
| [BONK](https://reddi-redd-web.vercel.app/runs/9a89144d-d47c-467e-adf2-f5317e6473dd) | Go deeper on post-quantum exposure. |

Agents can start a brief without a person: `/?mint=<mint>&auto=1`, `POST /api/brief`, or the MCP
server at `/api/mcp` ([API notes](API.md)).

## Answers as submitted

### What role does the CoinGecko API play?

CoinGecko is the evidence every sentence is checked against. Only the Researcher agent calls
CoinGecko. It stores each figure as an observation with its endpoint, JSON pointer, retrieval time
and response digest, and hands each specialist a pack of those observations. A specialist can only
cite its pack, and a deterministic checker withholds any sentence whose number, unit or mint does not
match the observation it cites. The endpoints each agent uses are listed in
[COINGECKO-API.md](COINGECKO-API.md).

Limits stated in the entry: the checker tests numeric claims against cited values, allowing for
rounding. It does not validate every interpretation in free text, and it cannot prove CoinGecko
itself is right, so the brief also shows an independent cross-check from keyless sources with a
drift flag. Several endpoints need the Analyst plan; each of those calls is optional, and a missing
or plan-restricted field is reported as such, never inferred.

### How does the project use Solana?

The subject of every brief is a Solana asset: a mint and its pools on Solana mainnet, read through
CoinGecko's on-chain endpoints. For tokenized stocks the agent also reads each wrapper's mint over
Solana RPC and explains its Token-2022 issuer controls (permanent delegate, pause, scaled amount
multiplier).

The agents are paid on Solana. The researcher opens one capped USDC budget, hires Market, Liquidity,
Safety and Composer agents from it, and each answer returns with a receipt signed by that agent's
wallet. Judge runs settle in test USDC on Solana devnet; the market data is live mainnet data. The
payment rail is Reddi Agent Protocol, which existed before the hackathon and is auxiliary here. The
research pipeline runs without it. A valid receipt proves what an agent charged for which request
and response. It does not prove any market fact; the claim checker does that job.

### Feedback on building with the CoinGecko API

The on-chain and RWA endpoints made this possible: one provider gave us pools, token authorities,
holders, the tokenized-stock wrappers and the underlying share price. Things that cost us time: in
token info, `mint_authority` and `freeze_authority` arrive as the strings "yes" and "no"; a pool's
`reserve_in_usd` counts both sides, which is easy to misread as one token's depth; `top_holders`
needs the Analyst plan, so a Demo-key build has to degrade gracefully; and several Ondo and
Securitize wrappers have no on-chain price. A per-field "as of" time on RWA reference prices would
help products that compare them with on-chain prices.

### Built during the hackathon

The repository was created on 4 December 2026. The CoinGecko evidence packs, claim checker, planner,
four specialist agents, tokenized-stock brief, A2UI answers, receipt verifier and web app are new.
Reddi Agent Protocol is a pre-existing dependency. Runs use free models, so a fresh run can take a
few minutes and is capped per day; the saved runs above always open.

## Related writing

A build write-up covering both Long Tail entries, "Right number, wrong pool", was published on
23 December 2026 at https://reddi.tech/blog/right-number-wrong-pool-coingecko-long-tail and entered
in the Long Tail builder writing contest (Open Web track).
