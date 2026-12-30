# Session handoff

**Parked, Thursday 31 December 2026 (Sydney).** The CoinGecko Long Tail hackathon has ended. Reddi-REDD was submitted to the AI Agents track on 13 December from `main` at `a039f3b`, which is also what the hosted app runs. There is no work in progress, no open pull request and nothing uncommitted. Written by Claude Code (Claude Fable 5.2). The earlier handoff of 5 December is in this file's Git history.

Read these first:

- [What was submitted](../docs/SUBMISSION.md): links, saved runs and the form answers.
- [Close-out retrospective](../docs/retrospectives/2026-12-long-tail-closeout.md): what held up, what went wrong, owner decisions to preserve, open issues.
- [Decisions](../docs/DECISIONS.md), [journal](../docs/JOURNAL.md) and [retrospectives](../docs/RETROSPECTIVES.md).

## Begin from a new checkout

Read [AGENTS.md](../AGENTS.md) (Codex reads it automatically; Claude starts at `CLAUDE.md`), run `npm install`, `npm test` and `python3 -B scripts/check.py`, then open [tracker #1](https://github.com/nissan/reddi-redd/issues/1), the live issue and [open pull requests](https://github.com/nissan/reddi-redd/pulls). Check the base and head SHA before claiming anything. The [issue mirrors](../docs/issues/) allow an offline spec review, but a stale snapshot cannot establish ownership. The delivery contract (claim, intake receipt, graph entry, mirrors, checks) applies to every model.

`npm run demo` and `npm run verify` need no key, wallet or network beyond npm.

## What is running

| Thing | State on 31 Dec | Owner action if it should stop |
|---|---|---|
| Web app, https://reddi-redd-web.vercel.app | Live, Vercel project `reddi-redd-web`, production on `main`. Fresh runs pay devnet test USDC from a server-held demo wallet, one at a time, capped per day. Saved runs open without spending. | Pause the Vercel project, or set the daily cap to 0. |
| Four specialist providers | Live on devnet, Vercel project `reddi-redd-providers-devnet`, listed in the devnet Reddi Agent Protocol app. | Pause the project; deregistering is a separate owner step. |
| Database | Supabase project `reddi-redd`. Merging a migration to `main` applies it to the live database. The same project holds GapWatch's `gapwatch` schema. | Do not pause without checking GapWatch. |
| Free models | Runs use free models through a model gateway; a fresh run takes a few minutes. | None. |

Nothing here spends real money. Keys and wallets are in the owner's password manager and are never printed, logged or committed.

## If work resumes

| Candidate | Where it is recorded | Needs |
|---|---|---|
| List the specialists on the Reddi Agent Protocol mainnet marketplace | [#16](https://github.com/nissan/reddi-redd/issues/16), [#10](https://github.com/nissan/reddi-redd/issues/10), [#12](https://github.com/nissan/reddi-redd/issues/12) and [reddi-agent-protocol #1536](https://github.com/nissan/reddi-agent-protocol/issues/1536) | Owner: wallets, limits, registration spend |
| Sell the tokenized-stock brief to other agents | [#41](https://github.com/nissan/reddi-redd/issues/41) | Owner decision on mainnet spend |
| Agent-composed brief from the shared catalog | [#76](https://github.com/nissan/reddi-redd/issues/76), `nissan/reddi-ui` | Builder |
| Compare specialist models on pinned evidence packs | [#8](https://github.com/nissan/reddi-redd/issues/8) | Builder; model spend approval |
| Close the delivered issues against evidence | The table in the close-out retrospective | Owner confirmation of scenarios |

## Rules that still apply

- **Live calls cannot run in a default cloud sandbox**: CoinGecko, Solana RPC, the model gateway and the hosted app are blocked there. Live checks ran on the owner's Mac with keys read into the child process only.
- **Merging, deploying, spending, provider registration and settings changes need the owner.** Merging to `main` redeploys the web app; changes under `providers/` redeploy the providers.
- One branch per outcome; claim the issue first; no force-push; rerun `scripts/check.py` and `npm test` before asking for review.

### Builder handoff

Use: “Begin as builder on issue N. Recheck claims, upstream proof and owned paths. Report the accepted scenario, first verification command and remaining owner decisions. Use one branch for this outcome.” Finish with the journal checkpoint and the next unblocked action.

### Reviewer handoff

Use: “Review PR P at SHA S for issue N. Read the live scenario and relevant sources. Compare the full diff, rerun the positive and negative checks, and post findings with evidence. Identify what you could not verify. Leave the builder's branch untouched.”
