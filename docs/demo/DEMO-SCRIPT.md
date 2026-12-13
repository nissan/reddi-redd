# Reddi-REDD demo video script (≤ 3:00)

Scene lines live in `scripts/demo/scenes.json`; `scripts/demo/record-web-demo.mjs` records one silent clip per scene, a draft voiceover (Kokoro-82M, voice `af_heart`, made one line at a time with `~/rap-marketing/scripts/kokoro_say.py` in the `~/code/Kokoro-FastAPI` venv, the same as the GapWatch kit; no server needed) and a rough cut. To remake only the voice and cuts from clips already recorded, add `--recut`. Re-record the voice in the booth over `reddi-redd-demo-silent.mp4`, or per scene over `clips/<scene>.mp4`. Each clip carries an on-screen caption with its evidence class.

Story (from the 8 Dec judge review): open on the refusal, show the agent acting on its own, give the tokenized-stock comparison real time, keep payment short. Framing: the Researcher is our agent and runs the CoinGecko workflow. The specialists are hired through the Reddi Agent Protocol and are swappable; payment is a supporting layer, not the core.

| # | Screen | Caption | Voiceover |
|---|---|---|---|
| 1 | [POPCAT](https://reddi-redd-web.vercel.app/runs/c28c7c02-d5fb-4bd4-8175-d24adcc54039) → Liquidity → Go deeper → Paid follow-up 1. Compare L22 and L23. | Right number, wrong pool | Meet Reddi-REDD. Our AI agents research Solana tokens using CoinGecko. Here, the liquidity agent reported a hundred and sixty-one dollars. The pool held four hundred and sixteen. Right number, wrong pool. Reddi-REDD caught the mix-up and withheld the claim. |
| 2 | Home page: the examples gallery, then type JUP and press Find; the candidate mints are listed. | Live CoinGecko lookup · nothing paid yet | Open a finished brief in one tap, or start your own. Names collide on Solana, so the agent searches CoinGecko and lists the candidate mints. Nothing runs until you confirm the exact one. |
| 3 | Pick the JUP mint; the plan and the quote appear. | Live CoinGecko baseline · quote only | The researcher reads a baseline from CoinGecko: pools, token info and top holders. It plans the work: market, liquidity and safety specialists, plus a composer. It adds a deeper safety pass when the holders look concentrated, and quotes the cost before anything is spent. |
| 4 | The run page in the 3D flow view: Researcher ("Our agent"), specialists ("Hired via RAP · swappable"), CoinGecko calls and results returning, through to "Report ready · Read the brief"; click it. | Recorded run · CoinGecko data · Solana devnet test USDC | Give the researcher an exact mint and it can run on its own within a spending cap. Other agents can call it by link, HTTP or MCP. Follow the beams. Each one follows an event in this recorded run, from a CoinGecko request to a specialist reply or a payment in test USDC on Solana devnet. Watch those specialists come together at the end. |
| 5 | The brief: result card, the three answer cards, the visuals with the 3D / 2D toggle switched once, the post-quantum exposure section, then one citation opened. | Brief from the run above | Is the market real? Can you get out? Can someone mint or freeze your tokens? Open a citation and you can see the endpoint, field and value behind the answer. The checker compares the numbers with their evidence and explains what it withheld. |
| 6 | Go deeper on Post-quantum exposure for the JUP brief: the panel draws the Ed25519 keys that can exercise the token's controls, the key map of who can change it and who signs, and the post-quantum plans; scroll once, close. Then the BONK brief (run 9a89144d), same Go deeper, hold. Both Budgets are closed, so it reads the stored run and hires no one; the line says what Go deeper can do while a Budget is open. | Go deeper · post-quantum exposure · stored run, nothing paid | Want more on one answer? Go deeper. While the budget is open, that can hire the specialist again through RAP, and the answer comes back as interface, composed on the fly with A2UI from the same checked figures. Here is post-quantum exposure, for Jupiter, and for BONK. |
| 7 | Home page: type Tesla, press Compare Solana wrappers; the wrapper table: each wrapper's price against the share, pool reserve, issuer controls, and the closest wrapper called out. | Live CoinGecko data · Solana mainnet mint reads | The same agent covers tokenized stocks. For Tesla it finds every Solana wrapper CoinGecko lists, and compares each one with the real share price, the depth of its pool, and what its issuer can do to your tokens. One page tells you which wrapper tracks the share. |
| 9 | Payment trace table (tokens, charge, signed receipt per specialist), then the Budget close transaction on Solana Explorer (devnet). | Solana devnet · test USDC | Every run leaves evidence. Each specialist's tokens, charge and signed receipt are listed, the unused budget goes back, and the whole run costs a fraction of a cent. |
| 9b | Keep the QR code for [the same Jupiter run](https://reddi-redd-web.vercel.app/runs/63dfc3d9-8128-4c23-b9bc-3911e0986093) on screen. In Payment trace, select Verify in this browser for each receipt, then closed. | Four signatures · 0.003366 test USDC | Scan to open this Jupiter run. Verify all four receipts right in your browser. Check the signed amounts, then follow the budget on Solana devnet. |
| 11 | Ride the beam: the JUP run (63dfc3d9) replayed at 3x, the 3D stage pinned full-frame with its buttons hidden. The ride is sped into 5 s, the robot assembly runs at about 2x for 10.5 s, then a 10.5 s hold on the finished robot with an end card from 16 s: reddi-redd-web.vercel.app · Open source · callable by link, HTTP or MCP · Market data from CoinGecko · Solana devnet · Not investment advice. Music: the final chorus of the app's song "Reddi Assemble" (`public/audio/assemble-song.mp3`, 1:56.3–2:22.3), so "Ready, ready for the team" lands as the assembly starts; the line comes in at 19 s with the music ducked. | Ride the beam · recorded devnet events · no new payment | When the brief is done, the whole team assembles. Reddi-REDD: research you can verify. |

## Three-minute edit

Keep the full Ride the Beam sequence and the robot. The 2:58.37 reference cut starts the
finale at about 2:32. In scene 4, crop in enough to read a CoinGecko request, a specialist reply
and a devnet payment. Follow the matching colours in scene 11. Let the assembly and chorus play
before the final line. The robot represents the team completing the report. Keep the run ID,
replay status and attribution readable. Use the same 10 December Jupiter budget `hy81…Vzii` for both payment scenes.

Check the actual exported duration after any voice change. Keep the final card under 3:00 total.
Verify both audio and video streams and watch the last 26 seconds before uploading. An older
booth export ends on the README. Add the signed-out video URL to the README once published.

### Jupiter highlights · preferred finale for the December 11 cut

Run `python3 scripts/demo/jupiter-highlights.py ~/code/reddi-redd-captures/demo/FINAL finale.mp4`
with FFmpeg, ffprobe and rsvg-convert installed. This produces a standalone replacement for scene 11.
It requires the specific original captures, checks both hashes and leaves the originals untouched.
Use it in place of the older continuous ride in the table above. Replace both picture and sound
at 2:32.400 in the 30 fps edit. Mute the old scene audio.

The ride uses two of the 19 CoinGecko requests (pool discovery and top holders) from the same
Jupiter trace. Keep the replay highlights label. The four specialists return, the budget closes,
and the checked cards appear beside the browser handoff. The inset shows the brief from the same
recording. It illustrates the resulting UI, not an extra on-chain event. At 12 seconds the flash
meets the song cue at 2:01.3. The music plays at its original tempo from 1:49.3. The closing line
starts at 19.3 seconds. Confirm 779 frames including the URL.

## Booth notes
- Scene 4 is a replay of a finished paid run, sped up to fit the line; no new run is paid for the recording.
- Never call the CoinGecko x402 call a "first", and keep payment to scenes 4 and 9.
- Say "devnet test USDC", never just "USDC", for the paid run.
- End on scene 11's card: the CoinGecko attribution and "Not investment advice" are on it.
- Scene 11's booth reference audio is the song with the draft line. If you record your own line for it, mix the song back under it (the recorder's `assemble()` filter, with your take as the voice).
- The cut is 2:59.4 with the draft voice; takes much longer than the draft lines push it past 3:00.

## Before you record the booth shots
- Browser: a fresh profile or private window, signed out of GitHub and Vercel.
- Terminal: `git clone https://github.com/nissan/reddi-redd && cd reddi-redd && npm install`, large font, empty scrollback, no `.env`.
- Check every frame for keys, RPC URLs with keys, `op` output and private tabs. Re-record rather than blur.

## If something goes wrong on camera
- `--online` hits an RPC rate limit: run without `--online` and say "and with one flag it checks the chain too".
- The run page looks cramped: use the 2D view; it shows the same events.

Log the finished video in [the collateral index](../collateral/README.md) with its evidence class, and keep the file in the project files, not in git.
