# Reddi-REDD demo video script (≤ 3:00)

Scene lines live in `scripts/demo/scenes.json`; `scripts/demo/record-web-demo.mjs` records one silent clip per scene, a draft voiceover (Kokoro-82M, voice `af_heart`, made one line at a time with `~/rap-marketing/scripts/kokoro_say.py` in the `~/code/Kokoro-FastAPI` venv, the same as the GapWatch kit; no server needed) and a rough cut. To remake only the voice and cuts from clips already recorded, add `--recut`. Re-record the voice in the booth over `reddi-redd-demo-silent.mp4`, or per scene over `clips/<scene>.mp4`. Each clip carries an on-screen caption with its evidence class.

Framing: the Researcher is our agent and runs the CoinGecko workflow. The specialists are hired through the Reddi Agent Protocol and are swappable; payment is a supporting layer, not the core.

| # | Screen | Caption | Voiceover |
|---|---|---|---|
| 1 | Home page; open "How the specialists are paid" | Reddi-REDD · hosted web app | Before you buy a Solana token, you want three answers. Is the market real? Is there liquidity to get out? And can someone mint or freeze your tokens? Reddi-REDD answers them from CoinGecko data, and checks every number against the CoinGecko field it came from. |
| 2 | Choose paid devnet, type JUP, Find; candidate mints listed | Live CoinGecko lookup · nothing paid yet | First, find the token. Names collide on Solana, so we search CoinGecko and list the candidate mints. No agent is hired until you confirm the exact one. |
| 3 | Pick the JUP mint; plan and quote appear | Live CoinGecko baseline · quote only | Our researcher agent reads a baseline from CoinGecko and proposes a plan: market, liquidity and safety specialists, plus a composer. Here it added a deep safety pass, because the top ten holders own most of the supply. The cost is quoted before anything is spent. |
| 4 | Press Run the agents; live flow with "Our agent" and "Hired via RAP · swappable" tags until the brief appears | Paid run · Solana devnet, test USDC · live CoinGecko data | Now we run it. The researcher is our agent. It pulls each figure from CoinGecko and hands it to a specialist. The specialists are hired for this run through the Reddi Agent Protocol, and any of them can be swapped for a better agent without changing the researcher's workflow. Payment is a supporting layer: a small Budget is locked on Solana, each specialist is charged for the tokens it used, and signs a receipt. |
| 5 | Brief: result card, market tiles, liquidity bars, holder concentration, the three answer cards, then one citation opened | Brief from the run above | The brief opens with the answers: market tiles, where the liquidity sits, who holds the supply, and a verdict for each question. Every figure is a citation, back to the exact CoinGecko endpoint and field. A claim checker withholds any figure that doesn't match its source, and the composer can't add numbers of its own. |
| 6 | Payment trace table (tokens, charge, signed receipt per specialist), then the Budget close transaction on Solana Explorer (devnet) | Solana devnet · test USDC | When the brief is done, the Budget closes and unused USDC goes back. Each specialist's tokens, charge and signed receipt are listed, this run cost a fraction of a cent, and every payment can be checked on chain. |
| 7 | Same run, Replay at 1/10x | Replay of the same run at one tenth speed | Here is the same run replayed at one tenth speed. Long model thinking is compressed and labelled with its real duration, so you can follow every message, payment and result. |
| 8 | Phone width: home, then the run in the portrait 2D flow | Same web app on a phone · wallet connect is optional | The same web app works on a phone. Connecting a wallet is optional: it only shows your address, signs nothing, and the demo wallet still pays. |
| 8b | **Record live in the booth.** Terminal in a fresh clone with no `.env`: `npm run verify -- fixtures/runs/2026-12-06-jup-devnet.json --online`; let the PASS lines and VERIFIED print | Recorded devnet run fixture · keyless check | And you don't have to trust our video. Clone the repo and run one command, with no keys and no wallet. It re-checks every receipt's signature, recomputes every charge, and confirms the Budget on chain. |
| 9 | Tesla tokenized-stock brief in the repo (fixtures/rwa-live/brief-tesla.md) | Live CoinGecko data · Solana mainnet mint reads | The same researcher also checks tokenized stocks, comparing every Solana wrapper of a stock by peg gap, liquidity and issuer controls. Reddi-REDD: receipted due diligence, built on CoinGecko and Solana. Market data from CoinGecko. Not investment advice. |

## Booth notes
- Scene 4 runs in real time (a live paid run can take one to three minutes). The rough cut speeds it up to fit the line; for the final cut, either keep it sped up with a "sped up" caption or trim the wait.
- Say "devnet test USDC", never just "USDC", for the paid run.
- End with the CoinGecko attribution and "Not investment advice".

## Before you record the booth shots
- Browser: a fresh profile or private window, signed out of GitHub and Vercel.
- Terminal: `git clone https://github.com/nissan/reddi-redd && cd reddi-redd && npm install`, large font, empty scrollback, no `.env`.
- Check every frame for keys, RPC URLs with keys, `op` output and private tabs. Re-record rather than blur.

## If something goes wrong on camera
- `--online` hits an RPC rate limit: run without `--online` and say "and with one flag it checks the chain too".
- The run page looks cramped: use the 2D view toggle; it shows the same events.

Log the finished video in [the collateral index](../collateral/README.md) with its evidence class, and keep the file in the project files, not in git.
