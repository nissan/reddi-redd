# Session handoff

**Checkpoint, Saturday 5 December 2026, 4:45 pm Sydney (AEDT, UTC+11).** Written by Claude Code (Opus 5.5) so that Codex or a local model (rtwin1) can continue until Claude usage resets on **Sunday 6 December, 3 pm Sydney**. `main` is at `24cc884` (PR 30 merged). `npm test` passes 47/47 and `python3 -B scripts/check.py` passes on that commit.

## Begin from a new checkout

Read [AGENTS.md](../AGENTS.md) (Codex reads it automatically; Claude starts at `CLAUDE.md`), run `npm install`, `npm test` and `python3 -B scripts/check.py`, then open [tracker #1](https://github.com/nissan/reddi-redd/issues/1), the live issue and [open pull requests](https://github.com/nissan/reddi-redd/pulls). Check the base and head SHA before claiming anything. With GitHub CLI access: `gh issue view N --comments` and `gh pr view N --json headRefOid,statusCheckRollup`. The [issue mirrors](../docs/issues/) allow an offline spec review, but a stale snapshot cannot establish ownership. The delivery contract (claim, intake receipt, graph entry, mirrors, checks) applies to every model.

## Where things stand

| Area | State on 5 Dec | Evidence |
|---|---|---|
| Fixture demo, evidence packs, claim checker | Merged. `npm run demo` runs keyless. | PR 20 |
| Devnet providers (market, liquidity, safety, composer) | Live on Vercel (`reddi-redd-providers-devnet`), Supabase Postgres state, registered on devnet by Nissan. First paid JUP brief: one Budget paid three providers, all receipts verified, but findings were cut off at 900 tokens and the charge printed as 0. | PR 25 merged; **PR 26 open** fixes both |
| Tokenized-stock wrapper brief (#27) | Done. `npm run demo -- --stock tesla --live` compares every Solana wrapper of a stock on peg gap, liquidity and Token-2022 issuer controls (pause, permanent delegate, scaled UI multiplier). | PR 30, issue 27 closed |
| After-hours drift (#28) | Code merged, issue **open**: needs one live run during NYSE regular hours. | PR 30 |
| CoinGecko over x402 on Solana (#29) | Done. One paid mainnet call (0.005 USDC) settled and is shown in the brief. | PR 30, tx `FTZQyx…fW8`, issue 29 closed |
| Judge web app ([#9](https://github.com/nissan/reddi-redd/issues/9)) and live agent-flow view ([#33](https://github.com/nissan/reddi-redd/issues/33)) | **Not started; top priority.** Nissan (5 Dec evening): judges must start the agents from a web page and watch an animated view of the messages, payments and results as they return, with a slowed replay (1/5x, 1/10x). | Issue 33 filed 5 Dec |
| Solana Mobile webshell app (#21–#23) | Plan merged (PR 24). Cannot enter the Seeker Mobile track (wrapped web apps are excluded); the native app there is a separate project, `nissan/reddi-afterhours`, which must not depend on reddi-redd's agents. Owner has not decided whether #22–#23 continue. | PR 24 merged |
| Vercel spend | Investigated; spend controls pending owner action. | Project notes only |

## Next work, in order

| # | Work packet | Who can do it | Next action and proof |
|---|---|---|---|
| 1 | [PR 26](https://github.com/nissan/reddi-redd/pull/26) paid devnet findings | Reviewer (any model), then Nissan merges | Review the diff (token cap 900→4000, charge units). Merge redeploys providers; then rerun the paid JUP brief on Nissan's Mac and confirm findings appear and the charge is about 0.00012 USDC per call. Do not touch `providers/*`, `src/brief.ts`, `src/specialists/*`, `src/rap/*` from another branch while it is open. |
| 2 | List providers on the devnet RAP app | Builder with Nissan | The listing step was sent to the mainnet RAP app and refused. Find the provider-kit flag/env that targets `devnet.agent-protocol.reddi.tech` (RAP_APP_URL=devnet) and give Nissan the command. |
| 3 | [#9](https://github.com/nissan/reddi-redd/issues/9) web app, then [#33](https://github.com/nissan/reddi-redd/issues/33) animated flow view | Builder (Codex or Claude) | The hosted page where a judge confirms an asset, accepts the quote and starts the agents, plus a live view driven by real run events (never a scripted replay shown as live). Design the event stream first so CLI and web share it. Must land before the **10 Dec** feature freeze; it is the biggest gap against the Design and demo criterion. Mobile-friendly layout from #21 is welcome but the Android APK and dApp Store (#22, #23) are not part of this entry. |
| 4 | [#13](https://github.com/nissan/reddi-redd/issues/13) / [#11](https://github.com/nissan/reddi-redd/issues/11) submission package | Builder, docs-safe for a local model | README sections the listing requires ("How CoinGecko API is used", "How Solana is used", `.env.example`, attribution), 2–4 screenshots, a judge path from a fresh checkout, a ≤3 min video script. Use the real captures in `fixtures/rwa-live/` (Tesla brief, paid x402 brief). |
| 5 | [#28](https://github.com/nissan/reddi-redd/issues/28) open-market run | Nissan's Mac | First window: **Monday 7 Dec 9:30 ET = Tuesday 8 Dec 1:30 am Sydney**. Run `npm run demo -- --stock tesla --live` with the CoinGecko key, commit the brief under `fixtures/rwa-live/`, close #28 with it. |
| 6 | Mainnet set ([#16](https://github.com/nissan/reddi-redd/issues/16), [#10](https://github.com/nissan/reddi-redd/issues/10), [#12](https://github.com/nissan/reddi-redd/issues/12)) | Builder + owner | Reassess at noon Sydney on 12 Dec. Needs owner-approved wallets and limits. |

**Demo and blog collateral:** record what you capture in [docs/collateral](../docs/collateral/README.md). Live runs above (packets 1, 4 and 5) are the moments to take screenshots and screen recordings.

Optional follow-ups from the stock work: Ondo and Securitize Solana wrappers often have no CoinGecko price (shown as "no price", not hidden); wiring x402 into the hosted providers would need an owner decision on mainnet spend.

## Deadlines (Sydney time)

- CoinGecko Analyst access form: **13 Dec 10:59 am** (12 Dec 23:59 UTC), https://tally.so/r/4arjxO.
- Feature freeze after **10 Dec**; dApp Store submission target 10 Dec.
- Superteam Earn submission: **16 Dec 10:59 am** (15 Dec 23:59 UTC). Winners 22 Dec.

## Rules a non-Claude model must keep

- **Live calls cannot run in a cloud sandbox**: CoinGecko, Solana RPC, OpenRouter and RAP hosts are blocked there. Live runs happen on Nissan's Mac (`~/code/reddi-redd`) with keys read from 1Password into the child process only (`op read` inline). Never print, log or commit the CoinGecko key, an RPC URL with a key, a keypair or a Budget key.
- **Mainnet spend needs Nissan.** The x402 payer holds about 0.10 USDC under a $0.10 total ceiling (`REDD_X402_MAX_TOTAL_USDC=0.10`, `REDD_X402_KEYPAIR_PATH`). Nissan runs paid commands in his own terminal.
- Merging, deploying, provider registration, settings changes and anything sent outside the repo need Nissan. Merging to `main` also applies Supabase migrations to the live database.
- One branch per outcome; claim the issue first; no force-push; rerun `scripts/check.py` and `npm test` before asking for review.
- Some PRs merge `providers/*` changes that redeploy Vercel; avoid unnecessary pushes there (Vercel build spend).

## Picking a model for a packet

- **Codex**: full builder or reviewer under this contract. Good fit for packets 1, 2 and 4.
- **rtwin1 (local)**: prefer read-only review, docs and fixture work (packet 4, review of PR 26) that `npm test` and `scripts/check.py` can verify offline. Record its model identity and settings as unknown if they are not known. Leave on-chain, deployment and credential steps for Codex/Claude with Nissan.

### Builder handoff

Use: “Begin as builder on issue N. Recheck claims, upstream proof and owned paths. Report the accepted scenario, first verification command and remaining owner decisions. Use one branch for this outcome.” Finish with the journal checkpoint and the next unblocked action.

### Reviewer handoff

Use: “Review PR P at SHA S for issue N. Read the live scenario and relevant sources. Compare the full diff, rerun the positive and negative checks, and post findings with evidence. Identify what you could not verify. Leave the builder's branch untouched.”

The [journal](../docs/JOURNAL.md) and [retrospective](../docs/RETROSPECTIVES.md) record earlier decisions.
