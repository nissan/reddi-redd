# Demo video script (≤ 3 minutes)

For the submission video (#13): you record the screen, plus your voice or face, over these shots. Each shot is one screen action and the lines to say over it. Spoken length is about 2:45 at an easy pace, which leaves room under the 3:00 limit.

Evidence classes on screen: **live CoinGecko data** for a real Solana token, **devnet** test USDC for the specialist payments. Never call a devnet charge "real money" or "mainnet".

## Before you record

- **Browser:** a fresh profile or a private window, signed out of GitHub and Vercel, with only these tabs open:
  1. https://reddi-redd-web.vercel.app
  2. https://reddi-redd-web.vercel.app/runs/6d871bb4-8d64-4098-9101-e12a1ffe99ec. This is a finished paid devnet JUP run: four specialists, 0.001878 USDC, and a Safety sentence the claim checker withheld.
  3. [Budget 9SR8Mt… on Solana Explorer (devnet)](https://explorer.solana.com/address/9SR8MtJ2gchCFPXtuyCpVUsmrgHBETHXoziQEfB8hRsq?cluster=devnet)
- **Terminal:** a fresh clone with large font and nothing else in the scrollback: `git clone https://github.com/nissan/reddi-redd && cd reddi-redd && npm install`. Do not use a checkout that has a `.env`.
- Check every frame for keys, RPC URLs with keys, `op` output and private tabs. Re-record rather than blur.
- The hosted app allows 20 paid runs a day. Shot 3 starts a new run but doesn't wait for it; the replay in shot 4 carries the story.

## Shots

| # | Time | Screen | Say |
|---|---|---|---|
| 1 | 0:00–0:20 | Tab 1, home page, top. | "Reddi-REDD is a due-diligence agent for Solana tokens. You name a token and it writes a brief. Every market figure in that brief cites the exact CoinGecko response it came from, and a deterministic checker removes any sentence it can't back up." |
| 2 | 0:20–0:40 | Type `JUP` and press Find. The candidate list appears; point at the mint addresses. | "First it confirms which token you mean. Names collide on Solana, so it searches CoinGecko's on-chain pools and shows the actual mints. Nothing is bought or hired until you pick one." |
| 3 | 0:40–0:55 | Pick Jupiter. The quote shows; open "How the specialists are paid" and leave it open for a beat. | "Then it plans the work and quotes a price up front. Our Researcher agent runs the CoinGecko workflow. The writing is done by specialist agents it hires through the Reddi Agent Protocol, paid per token in devnet USDC from a capped Budget." |
| 4 | 0:55–1:35 | Tab 2, run page. Press Replay at a fast speed and let the 3D flow play: CoinGecko calls into the Researcher, gold payment hops to Market, Liquidity, Safety and Composer, the vault lighting up. Pause on one "receipt verified" chip. | "This is a finished paid run, replayed from its stored events. Blue is CoinGecko data coming in, gold is payment going out. The Researcher is ours. Market, Liquidity, Safety and Composer are hired agents: if a better one appears on the protocol, we swap it without touching our workflow. Each answer comes back with a receipt signed by that agent's wallet, stating its tokens and its charge, and we check it before using the answer." |
| 5 | 1:35–2:05 | Scroll to the brief. Show a Market finding with its `[M1]`-style citation, then the Evidence list line it points to (endpoint, JSON pointer, value, time, digest). Then the Safety line "Withheld by the claim checker". | "Here's the brief. Each figure cites an observation: the endpoint, the field inside the response, the value and when it was fetched. And here the Safety agent wrote a number that no evidence supported, so the checker withheld the sentence. It stays visible, and it's still paid for, because the work was done." |
| 6 | 2:05–2:20 | Scroll to Payments. Show the four charges and the total, then click through to the Budget on Explorer (or switch to tab 3). | "Payments: four calls, under two-tenths of a cent of test USDC in total. Unused funds go back when the Budget closes, and you can see it all on Solana Explorer." |
| 7 | 2:20–2:45 | Terminal: `npm run verify -- fixtures/runs/2026-12-06-jup-devnet.json --online`. Let the PASS lines and VERIFIED print. | "And you don't have to trust our video. Clone the repo and run one command, with no keys and no wallet. It re-checks every receipt's signature, recomputes every charge from the tokens and the published rates, and confirms the Budget and the agents on chain." |
| 8 | 2:45–2:55 | Back to tab 1, or the GitHub repo page. | "Reddi-REDD: grounded crypto research, built on CoinGecko, where every number and every cent can be checked. Links are below." |

## If something goes wrong on camera

- **Find returns nothing or the live quote is slow:** cut shots 2 and 3 short and go straight to shot 4. The replay doesn't need a network round-trip.
- **`--online` hits an RPC rate limit:** run it without `--online`. The offline check is the main point; say "and with one flag it checks the chain too".
- **The run page looks cramped:** use the 2D view toggle. It shows the same events.

## Optional extras, if there's time to spare

- The phone view of the same run page (PR 51) for a 5-second cutaway.
- `npm run demo` in the terminal: the keyless synthetic walk-through, labelled synthetic.

Log the finished video in the table in [README.md](README.md) with its evidence class, and store the file in the project files, not in git.
