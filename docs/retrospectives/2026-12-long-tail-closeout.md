# Long Tail hackathon close-out · Reddi-REDD

Written 31 December 2026 (Sydney) by Claude Code (Claude Fable 5.2, cloud session, reasoning tier
unknown) at the owner's request to park the project. It covers 4 to 13 December 2026. The entry as
submitted is in [SUBMISSION.md](../SUBMISSION.md). Measured time, token cost and the judging result
were not recorded and are unknown here.

## Outcome

One entry was submitted to the AI Agents track on 13 December from `main` at `a039f3b`. The
repository went from sixteen outcome issues and no product code on 4 December to a hosted web app,
four specialist providers paid on Solana devnet, a deterministic claim checker, an HTTP and MCP
entry point for other agents. Mainnet payment for the
specialists was planned ([#10](https://github.com/nissan/reddi-redd/issues/10),
[#12](https://github.com/nissan/reddi-redd/issues/12),
[#16](https://github.com/nissan/reddi-redd/issues/16)) and was not built. The only mainnet payment
was one 0.005 USDC CoinGecko call over x402 on 5 December.

## What held up

| Practice | Evidence | Decision |
|---|---|---|
| Only the Researcher calls the data source. Specialists cite a pack of observations (endpoint, JSON pointer, retrieval time, digest) and a deterministic checker withholds any sentence whose number, unit or mint does not match. | The POPCAT run: a liquidity figure of $161.34 was attached to the wrong pool and withheld. That catch became the opening of the demo. | **KEEP.** It is the product. |
| Verdicts (Clear, Caution, Unknown) come from fixed thresholds over cited figures, not from model output. | `src/answers.ts`, `test/brief.test.ts`. | **KEEP.** |
| Test the tariff against the meter before registering providers. | The planned 0.001 USDC per-call floor could not be collected: 100 tokens each way priced at 15 micro-USDC. The owner removed the per-call minimum on 4 December. | **KEEP** a small tariff fixture ahead of any registration. |
| One redacted event stream feeds the CLI, the live flow view and the slowed replay. | `src/events.ts`; the replay spends nothing and is what judges were sent to. | **KEEP.** |
| Saved runs as the judged artefact. | Free models made a fresh run take about four minutes; two of ten runs died at the hosting time limit before it was raised. Saved runs always open. | **KEEP** for any demo that depends on slow or rate-limited models. |
| A keyless path for a reviewer: `npm run demo`, `npm run verify`, recorded fixtures. | README "Run it". | **KEEP.** |

## What went wrong

| Observation | What we changed | Still open |
|---|---|---|
| The first paid brief cut findings at 900 output tokens and printed the charge as 0. Free reasoning models think first; Safety used 6,438 tokens. | Output cap 8,000; quote estimates resized to measured usage. | A model comparison on pinned packs ([#8](https://github.com/nissan/reddi-redd/issues/8)) was never run. |
| The checker let "$700M" through because the figure was glued to a letter. | The checker reads compact figures; a negative test covers it. | The checker still cannot validate free-text interpretation. |
| A hosted run lost its Safety section, and runs died at the 300 second function limit. | Function limit raised to 800 seconds, a 14 minute lock, stale runs closed as failed after 15 minutes. | None known. |
| After paid follow-ups were added, two runs left Budgets open and the sweep recorded "close-failed" with no reason. The trace showed a provider's key had already closed each Budget 72 minutes after it opened, and the client did not recognise the program's "already closed" wording. | The client treats both "already closed" wordings as closed; close attempts are counted and retried. | By design anyone may close a Budget once its open period ends; the client had not allowed for that. A reusable session helper is proposed in [reddi-agent-protocol #1543](https://github.com/nissan/reddi-agent-protocol/issues/1543). |
| An answer that came back unusable (not valid JSON) was still charged. | The wording now says so. | Proposed in [reddi-agent-protocol #1544](https://github.com/nissan/reddi-agent-protocol/issues/1544). |
| The cloud build session could not reach CoinGecko, Solana RPC, the model gateway or the hosted app. Every live check went through the owner's Mac. | Recorded fixtures and keyless checks carried most of the testing. | A build environment with those hosts allowed would remove the dependency on one machine. |
| An independent price source was tried and dropped: the key authenticated but had no data entitlement. | Cross-checks use keyless sources only. | None. |
| The recorder filmed each page before first paint, so nine of ten scenes opened on white frames. | The recorder paints a dark background first (PR 159). | None. |
| Late requests kept arriving after the 10 December feature freeze (3D flow, Assemble, soundtrack, post-quantum section, paid follow-ups). | The owner's standing rule on 9 December made every ask part of the submission. All shipped. | The freeze date was a target, not a control. Decide in advance whether a freeze binds. |

## Decisions the owner made that a later session should not reopen without him

- Tariff: token floor, no per-call minimum (4 December).
- Reddi Agent Protocol is auxiliary to this entry, not its subject (6 December).
- The Agents entry is the web app only; no wrapped Android app (7 December).
- Judges' runs are paid from a server-held devnet wallet, one live run at a time, with a daily cap (6 December).
- Paid follow-ups keep the Budget open until Finalise, with a 60 minute idle close (10 December).
- Pyth is not used; free cross-check sources only (10 December).

The full list is in [DECISIONS.md](../DECISIONS.md).

## Open issues when parked

These stay open. Each line is the builder's reading on 31 December, not a per-scenario verification.

| Issues | Reading |
|---|---|
| [#1](https://github.com/nissan/reddi-redd/issues/1), [#13](https://github.com/nissan/reddi-redd/issues/13) | Entry delivered and submitted. Close when the owner accepts this record. |
| #2 to #9, #11, #14, #15, #21, #33 | Built and exercised on devnet or in the hosted app. Not closed because no one confirmed each scenario. |
| #10, #12, #16 | Mainnet reservation, paid deep run and mainnet provider set. Not built. Carried to the Reddi Agent Protocol roadmap as marketplace listings ([epic #1535](https://github.com/nissan/reddi-agent-protocol/issues/1535), [#1536](https://github.com/nissan/reddi-agent-protocol/issues/1536)). |
| #41 | Sell the tokenized-stock brief to other agents over x402. Needs an owner decision on mainnet spend. Carried to [reddi-agent-protocol #1537](https://github.com/nissan/reddi-agent-protocol/issues/1537). |
| #74, #75, #76 | Shared component catalog. The catalog and web renderer exist in `nissan/reddi-ui`; agent-composed briefs bound to evidence are partly built. |
| #120 | Assemble video bridge clips. Cosmetic. |

## Where things are

- Code: `main`. There were no open pull requests and no uncommitted work on 31 December. Old `claude/*` and `codex/*` branches are merged history and were left in place.
- Hosted: Vercel projects `reddi-redd-web` and `reddi-redd-providers-devnet`, Supabase project `reddi-redd` (also holds the GapWatch `gapwatch` schema). They keep running and keep their daily caps. Pausing or deleting them is the owner's decision.
- Demo source, captures and booth projects are on the owner's MacBook, not in git: `~/code/reddi-redd-captures/` and `~/rap-marketing/`.
- Secrets are in the owner's password manager. None are in this repository.

## Questions for the next session

- Is the hosted app meant to stay up, and who watches the devnet payer balance and the model credit?
- If mainnet listings go ahead, which specialist is listed first and under what spending limit?
- Should the claim checker move out of this repository so other Reddi Agent Protocol providers can use it?
