# Activity, decisions and blog evidence

One entry per material event. Link the issue, PR/commit, check, source, receipt or transaction that supports it. Separate the event date from the date an entry was reconstructed. Write “unknown” for missing timings, cost or model identity. A screenshot of a fixture, a devnet charge and a mainnet payout require different captions.

## 4 December 2026 · reconstructed planning history

| Event or decision | Why it mattered | Evidence and permissible claim |
|---|---|---|
| The Notion plan became a tracker and 12 outcome tickets. The second design pass added three provider contracts/activation outcomes. | A fresh contributor can trace the commercial hypothesis through the judge journey and release evidence. | [Tracker](https://github.com/nissan/reddi-redd/issues/1) and [provider contracts](https://github.com/nissan/reddi-redd/issues/14). This is planning evidence. |
| Use mint plus chain as asset identity. A missing listed-coin ID still permits pool-level diligence. | A name collision or a quote-side pool can produce a convincing brief about the wrong asset. | [Endpoint and fixture design](https://github.com/nissan/reddi-redd/issues/5). Proposed behavior, pending implementation. |
| Use deterministic checks for receipts, identity, quotas and math. Benchmark low-effort specialists and a medium-effort composer. | Reasoning depth can add latency and cost without adding evidence. | [Evaluation design](https://github.com/nissan/reddi-redd/issues/8). The model ranking remains unmeasured. |
| Treat the signed per-call charge separately from payout of a provider slice. | The judge can inspect both, at different times. | [Pinned RAP source and mainnet evidence](https://github.com/nissan/reddi-redd/issues/10). RAP demonstrated this lifecycle; a REDD payment is pending. |
| Require a tariff compatibility test before registering providers. | The stock meter yields 15 micro-USDC for a case where the planned floor is 1,000. The hook can reduce a metered charge only. | [Arithmetic and pinned source](https://github.com/nissan/reddi-redd/issues/14). Source-derived counterexample, pending an end-to-end REDD fixture. |
| Intake audit found 16 issues but zero commits, branches or local entry files. Reused #2 and prepared the bootstrap. | A second model had no checkout-based way to resume. | [Bootstrap issue](https://github.com/nissan/reddi-redd/issues/2) and its PR. A handoff check belongs in the first delivery cycle. |

## Write the next checkpoint

Date and timezone · issue/scenario · actor, model/provider and role · stage · base/head or deployment ID · action and reason · alternative considered · evidence URL and class (planned, source-derived, synthetic, devnet, mainnet or human observation) · measured time, cost, retries when available · blocker and owner · next action. Add a short factual headline and safe artifact reference for a future post. Strip credential values, Budget keys, wallet sign-in material and private payloads. Link public sources separately from private working notes.

**Possible blog entry:** “Why we tested a tariff before registering four agents.” Use the worked calculation and pinned metering source in #14. Follow up with real receipt and payout evidence when available. A successful REDD mainnet run, model-quality improvement and user demand remain unverified.

## 4 December 2026 · independent review and merge decision (Sydney)

Codex reviewed [the Workbench bootstrap (#17)](https://github.com/nissan/reddi-redd/pull/17) and [Rae’s independent assessment (#18)](https://github.com/nissan/reddi-redd/pull/18). The owner authorised merging both PRs. The independent report and issue snapshot are historical evidence from before the bootstrap landed. For current readiness, consult [the live tracker](https://github.com/nissan/reddi-redd/issues/1).

| Review finding | Disposition and next proof |
|---|---|
| The RAP meter cannot collect the proposed per-call minimum in the worked example. | Recommend removing the 0.001 USDC per-call minimum and retaining the 1 USDC minimum Budget. At 0.05/0.10 USDC per million input/output tokens, 100 of each costs 15 micro-USDC. Nissan owns the tariff decision in #1 before the scenarios in #7 and #14 change. |
| Mainnet pricing needs verifiable per-request cost. | Keep actual upstream cost × 1.30 as a candidate within the signed ADL ceiling. The hook lacks an upstream cost field. Require request-scoped attribution, concurrent Budgets, retry tests and billing isolation in #10/#14 before considering paid traffic. The proposed window and cap do not authorise spending. |
| Provider state and Budget keys must survive real operating conditions. | Require durable ledger, lease, replay and settlement state, a settlement sweep and restart proof. Permit a Postgres-backed service or serverless adapter subject to that proof. Exercise bearer-key protection and per-network payee parity before opening a Budget in #15/#16. |
| A judge needs one reproducible working path. | Prioritise the first Market devnet receipt for 7 December. On 8 December reassess specialist scope against the evidence. Keep both a hosted devnet path and a fresh-checkout demo in #11. At noon Sydney on 12 December reassess a one- or two-provider mainnet stretch against registration, metering and owner authorisation. These are targets. |
| Results must be reproducible under quota pressure. | Keep CoinGecko fetching in the orchestrator, record pinned model identities and label partial output after a bounded 429 retry. Prove numerical claims against cited values, units, mint and timestamp. Candidate follow-ups are a runnable fixture scaffold, deterministic claim validation and an end-to-end hosted judge test. Reconcile overlaps in #2/#8/#11 before filing. |
| The original review branch predates the Workbench intake workflow. | Preserve both original review blobs and their commit ancestry. Integrate a fresh intake receipt and run the mandatory live issue readback alongside the checkout tests. |

Evidence class is repository review and source-derived arithmetic. Product implementation, measured demo performance, registration, spending and publication each require their own evidence. Review time, cost and reasoning tier were not measured.

## 4 December 2026 · first runnable slice (Sydney)

Owner goal recorded in #1: complete the entry on both devnet and mainnet. Owner chose tariff option A (token floor, no per-call minimum; [decision](https://github.com/nissan/reddi-redd/issues/1#issuecomment-7409931736)). Hosting: Vercel with Supabase Postgres. Builder: Claude Code (Opus 5.5, standard tier) on `claude/project-thread-bu5ytk` from `324de96`, claims on #2 and #5.

Delivered a TypeScript workspace with a keyless `npm run demo`: CoinGecko client (de-duplicated requests, one bounded 429 retry, key only in a header), asset mapping that stops for confirmation, Market/Liquidity/Safety evidence packs with JSON pointers and digests, a deterministic claim checker, a planner whose one adaptive decision is the deep Safety pass, and a cited Markdown brief with CoinGecko attribution. Evidence class: synthetic fixtures and unit tests (17 passing). No live CoinGecko, Solana or model call has run: the cloud sandbox blocks those hosts. Next: live CoinGecko probe with the new Demo key, then the Market provider on the RAP provider kit and the first devnet receipt (#4/#14/#15).

## 5 December 2026 · tokenized stocks, x402 and model handover (Sydney)

Builder: Claude Code (Opus 5.5). [PR 30](https://github.com/nissan/reddi-redd/pull/30) merged as `24cc884`: a wrapper brief for tokenized stocks on Solana (#27, closed), an after-hours drift warning (#28, open until one run in NYSE regular hours) and CoinGecko pay-per-call over x402 on Solana (#29, closed). Evidence class: live CoinGecko and mainnet data captured on the owner's Mac (`fixtures/rwa-live/`), and one mainnet x402 payment of 0.005 USDC (tx `FTZQyxARaQvE3SMqRRDXuophDGyp1eZMJ48aEVYos1maXL3aFxTNELh5CNgmP6y4VqayoEnxCsYiEaSBBmhxfW8`) under an owner-set $0.10 ceiling. Claude usage paused until 6 Dec 3 pm Sydney, so [the handoff](../handoff/START-HERE.md) was rewritten for Codex or a local model with the work queue, deadlines and owner gates. Next: review PR 26, then rerun the paid devnet brief.
## 5 December 2026 · Solana Mobile app planned (Sydney)

Owner asked for a simple Solana Mobile app doing what the web front end does, and to confirm Bubblewrap is still acceptable for a dApp Store listing. Planner: Claude Code (Opus 5.5, cloud session; reasoning tier unknown) on `claude/project-thread-ljaiqx` from `2b38313`, planning only.

| Event or decision | Why it mattered | Evidence and permissible claim |
|---|---|---|
| Use the Solana Mobile `webshell` CLI (WebView shell), not Bubblewrap/TWA. | Solana Mobile replaced its Bubblewrap guidance on 11 Sep 2026 because browser Local Network Access restrictions break Mobile Wallet Adapter inside TWA wrappers. The shell handles wallet intents natively and needs no Digital Asset Links. | [Docs change](https://github.com/solana-mobile/solana-mobile-docs/pull/14) and [APK guide](https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk). Source-derived; no APK built yet. |
| Split the work into mobile web (#21), Android APK (#22) and dApp Store submission (#23), all outside the hackathon critical path. | Each has a different owner gate: none, application ID and keystore custody, then KYC/KYB, publisher wallet SOL and publication. | Issue contracts with draft Gherkin. Planning evidence. |
| Flag the cross-host RAP `/budget` handoff as the first design question. | The shell opens other hosts in the system browser, so Budget creation could strand the user outside the app. | [#21](https://github.com/nissan/reddi-redd/issues/21). Unverified until a device test. |

Open risks: KYC/KYB processing time is unpublished; review takes 3–4 business days, so submission is needed by 10 Dec for a listing before the cutoff; whether the store accepts a devnet-only app is undocumented; the full Publisher Policy could not be read from the cloud sandbox. Next action: owner starts KYC and chooses the application ID; #21 waits on #9.

## 8 December 2026 · readable brief and sentence audit built (Sydney)

Issues #58 (UC-027) and #42 (UC-023) · Claude Code, Opus 5.5 (cloud session, reasoning tier unknown), builder · stage Build → Review · base `f2ed8ea` on `claude/project-thread-okpxg2`.

| Event or decision | Why it mattered | Evidence and permissible claim |
|---|---|---|
| The finished brief now opens with three answers (is the market real, is there exit liquidity, can someone mint, freeze or dominate supply), each Clear, Caution or Unknown from fixed thresholds in `src/answers.ts`. No model output is read there. | The 8 Dec judge's-eye review found the brief read like a log with no verdict. Rules over cited figures keep the verdict out of the models' hands. | `test/brief.test.ts` SC-027-01, SC-027-05. On the recorded JUP run: market and liquidity Clear, safety Caution (top ten hold 64.7%). Recorded devnet evidence, not a new live run. |
| Figures read as "$696.1M" and "64.7%"; the citation keeps the exact value. Only figures matching a checked claim are rewritten; withheld sentences stay exactly as written. | Readability without losing auditability. | SC-027-02. Synthetic and recorded data. |
| The summary may now state a number equal, after the written rounding, to an observation cited in the same sentence. The finding checker now also reads compact figures ("$700M", "696 million"), which it used to skip. | The old checker let "$700M" through unchecked because the figure was glued to a letter. | SC-027-03/04 and the compact-figure negative test. Alternative considered: keep summaries number-free. The composer prompt is unchanged (changing it redeploys providers); the page shows each cited figure inside the citation chip instead. |
| Live runs read mint and freeze authority from the mint account over Solana RPC (public mainnet endpoint unless `REDD_MAINNET_RPC_URL` is set). A failed read is Unknown, never "none". | UC-027 step 5: a cheap check the agent should do itself. | Unit test with a stub reader. Not yet observed in a hosted live run. |
| Tapping a sentence opens its audit: claim check, cited observations (endpoint, pointer, exact value, retrieval time, digest) and the specialist's charge. The receipt is verified in the browser with WebCrypto ed25519 against the provider's published key, and must name the brief's Budget. Altered bytes fail. | UC-023: trust a brief without reading logs. | SC-023-01..05 in `test/brief.test.ts`; all four recorded receipts verified in headless Chromium at `/recorded/jup-devnet`. |
| Runs store the structured brief next to its Markdown in the existing `brief` jsonb column, so no migration. Runs stored before this change keep the Markdown view. | Merging applies migrations to the live database; avoiding one keeps the deploy reversible. | Code review. Hosted verification pending deploy. |

Next action: owner reviews the PR; after merge and deploy, one live run on the hosted app to verify the on-chain authority read and capture before/after screenshots (`docs/screenshots/02-brief.jpg` is the before).

## 31 December 2026 · project parked (Sydney)

Tracker #1 · Claude Code, Claude Fable 5.2 (Anthropic, cloud session, reasoning tier unknown), records only · stage Verify → parked · base `a039f3b` on `claude/project-thread-vm89ml`.

The owner said the hackathon has ended and asked for the code to be checked in and the documentation finalised. State found: `main` at `a039f3b`, the revision submitted on 13 December; no open pull requests; no uncommitted work in this checkout. Added the [submission record](SUBMISSION.md), the [close-out retrospective](retrospectives/2026-12-long-tail-closeout.md) and a parked [handoff](../handoff/START-HERE.md). Nothing was deployed, spent or changed in any hosted setting. Evidence class: repository review and project notes; no live run. The judging result, time and cost are unknown. Next action: the owner decides whether the hosted app stays up and whether the open issues are closed against this record.
