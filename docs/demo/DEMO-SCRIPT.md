# Reddi-REDD demo video script (≤ 3:00)

Scene lines live in `scripts/demo/scenes.json`; `scripts/demo/record-web-demo.mjs` records one silent clip per scene, a draft voiceover (Kokoro-82M, voice `af_heart`, made one line at a time with `~/rap-marketing/scripts/kokoro_say.py` in the `~/code/Kokoro-FastAPI` venv, the same as the GapWatch kit; no server needed) and a rough cut. To remake only the voice and cuts from clips already recorded, add `--recut`. Re-record the voice in the booth over `reddi-redd-demo-silent.mp4`, or per scene over `clips/<scene>.mp4`. Each clip carries an on-screen caption with its evidence class.

Story (from the 8 Dec judge review): open on the refusal, show the agent acting on its own, give the tokenized-stock comparison real time, keep payment short. Framing: the Researcher is our agent and runs the CoinGecko workflow. The specialists are hired through the Reddi Agent Protocol and are swappable; payment is a supporting layer, not the core.

| # | Screen | Caption | Voiceover |
|---|---|---|---|
| 1 | A finished brief with withheld sentences (PYTH run 355b8436): a struck-through sentence with the checker's reason, then the result card showing 17 passed / 3 withheld. | Finished brief · live CoinGecko data | Most research agents will tell you anything. This one refuses to state a number it can't prove. Reddi-REDD is a due-diligence agent for Solana tokens and tokenized stocks, and every figure in its brief is checked against the CoinGecko response it came from. |
| 2 | Home page: the examples gallery, then type JUP and press Find; the candidate mints are listed. | Live CoinGecko lookup · nothing paid yet | Open a finished brief in one tap, or start your own. Names collide on Solana, so the agent searches CoinGecko and lists the candidate mints. Nothing runs until you confirm the exact one. |
| 3 | Pick the JUP mint; the plan and the quote appear. | Live CoinGecko baseline · quote only | The researcher reads a baseline from CoinGecko and plans the work: market, liquidity and safety specialists, plus a composer. It adds a deeper safety pass when the holders look concentrated, and quotes the cost before anything is spent. |
| 4 | The run page in the 3D flow view: Researcher ("Our agent"), specialists ("Hired via RAP · swappable"), CoinGecko calls and results returning, through to "Report ready · Read the brief"; click it. | Paid run · Solana devnet, test USDC · live CoinGecko data | Then it runs on its own. The researcher is our agent: it pulls each figure from CoinGecko, cross-checks it against independent sources, and hands it to a specialist. The specialists are hired per run and can be swapped. Payment is a supporting layer, settled in devnet test USDC on Solana. |
| 5 | The brief: result card, the three answer cards, the visuals with the 3D / 2D toggle switched once, the post-quantum exposure section, then one citation opened. | Brief from the run above | The brief answers three questions. Is the market real? Can you get out? Can someone mint or freeze your tokens? Each answer has its pictures, and each figure is a citation back to the exact CoinGecko endpoint and field. Anything the claim checker can't match is withheld, and the brief says so. |
| 6 | Go deeper on Post-quantum exposure for the JUP brief: the panel draws the Ed25519 keys that can exercise the token's controls, the key map of who can change it and who signs, and the post-quantum plans; scroll once, close. Then the BONK brief (run 9a89144d), same Go deeper, hold. Both Budgets are closed, so it reads the stored run and hires no one. | Go deeper · post-quantum exposure · stored run, nothing paid | Want more on one answer? Go deeper. Take post-quantum exposure: which keys control this token, and what a quantum attacker would have to forge. Here it is for a blue chip, Jupiter, and for a meme coin, BONK. |
| 7 | Home page: type Tesla, press Compare Solana wrappers; the wrapper table: each wrapper's price against the share, pool reserve, issuer controls, and the closest wrapper called out. | Live CoinGecko data · Solana mainnet mint reads | The same agent covers tokenized stocks. For Tesla it finds every Solana wrapper CoinGecko lists, and compares each one with the real share price, the depth of its pool, and what its issuer can do to your tokens. One page tells you which wrapper tracks the share. |
| 8 | Synthetic mode, Check my wallet with the sample wallet: holdings listed and ranked, the riskiest suggested first. | Sample wallet · synthetic tokens · read-only | Or point it at a wallet. Connect one and it reads your holdings on Solana, read-only, ranks them by a CoinGecko safety baseline, and suggests which to brief first. |
| 9 | Payment trace table (tokens, charge, signed receipt per specialist), then the Budget close transaction on Solana Explorer (devnet). | Solana devnet · test USDC | Every run leaves evidence. Each specialist's tokens, charge and signed receipt are listed, the unused budget goes back, and the whole run costs a fraction of a cent. |
| 9b | **Record live in the booth.** Terminal in a fresh clone with no `.env`: `npm run verify -- fixtures/runs/2026-12-06-jup-devnet.json --online`; let the PASS lines and VERIFIED print. | Recorded devnet run fixture · keyless check | And you don't have to trust our video. Clone the repo and run one command, with no keys and no wallet. It re-checks every receipt and confirms the budget on chain. |
| 10 | docs/API.md or the README section "Let another agent call it" (one link, POST /api/brief, MCP), then back to the home page. | One link · HTTP · MCP | Other agents can call it too, by link, by HTTP or over MCP. Reddi-REDD: the research agent that refuses to state a number it can't prove. Market data from CoinGecko. Not investment advice. |

## Booth notes
- Scene 4 is a replay of a finished paid run, sped up to fit the line; no new run is paid for the recording.
- Never call the CoinGecko x402 call a "first", and keep payment to scenes 4 and 9.
- Say "devnet test USDC", never just "USDC", for the paid run.
- End with the CoinGecko attribution and "Not investment advice".

## Before you record the booth shots
- Browser: a fresh profile or private window, signed out of GitHub and Vercel.
- Terminal: `git clone https://github.com/nissan/reddi-redd && cd reddi-redd && npm install`, large font, empty scrollback, no `.env`.
- Check every frame for keys, RPC URLs with keys, `op` output and private tabs. Re-record rather than blur.

## If something goes wrong on camera
- `--online` hits an RPC rate limit: run without `--online` and say "and with one flag it checks the chain too".
- The run page looks cramped: use the 2D view; it shows the same events.

Log the finished video in [the collateral index](../collateral/README.md) with its evidence class, and keep the file in the project files, not in git.
