# Session handoff

**Checkpoint, 4 December 2026 (Sydney).** Sixteen outcome issues contain the founding hypothesis, user stories, Gherkin and design research. This branch supplies the repository bootstrap for #2. Product implementation, the clean-room judge demo, REDD provider registrations and a REDD mainnet payment still need runtime evidence. The earlier RAP mainnet payout was for other providers.

## Begin from a new checkout

Read [AGENTS.md](../AGENTS.md), run `python3 -B scripts/check.py`, then open [tracker #1](https://github.com/nissan/reddi-redd/issues/1), the live issue and [open pull requests](https://github.com/nissan/reddi-redd/pulls). Check the base and head SHA before claiming anything. A user with GitHub CLI access can inspect an issue with `gh issue view NUMBER --comments` and a candidate with `gh pr view NUMBER --json headRefOid,reviewDecision,statusCheckRollup`. The local [issue mirrors](../docs/issues/) allow an offline spec review. A stale snapshot cannot establish current ownership.

| Work packet | Role and boundary | Next action and required evidence |
|---|---|---|
| [#2 delivery home](https://github.com/nissan/reddi-redd/issues/2) | Bootstrap builder owns instructions, graph/mirrors, checks and process notes. A reviewer uses the same branch read-only. | Review this candidate in a clean checkout. Try both root entry points, run checks, deliberately stale a digest in a disposable copy and verify failure. Put findings on its PR. |
| [#14 tariff and ADL](https://github.com/nissan/reddi-redd/issues/14) | Pricing/ADL designer, Market row first. Independently review the arithmetic today. Implementation claim follows bootstrap acceptance and path coordination. | At 100 input and 100 output tokens the stock meter gives 15 micro-USDC against a proposed 1,000 minimum. Attach a version-pinned passing or failing fixture. Record the owner’s tariff decision if the proposed rule cannot be represented. |
| [#5 asset mapping](https://github.com/nissan/reddi-redd/issues/5) | Evidence designer. Review the draft listed/mint-only sample and citation contract separately from pricing. | Design a confirmed mint/pool fixture, including quote-side token, missing field and source pointer. Implementation waits for #2. |
| [#3 account access](https://github.com/nissan/reddi-redd/issues/3) | Nissan / operator. Can proceed alongside bootstrap. | Record redacted access and quota evidence or the outstanding dependency. |
| [#15 devnet registration](https://github.com/nissan/reddi-redd/issues/15) → [#4 Market call](https://github.com/nissan/reddi-redd/issues/4) | Provider operator and integration builder. Market-only activation can precede the other three roles. | Requires a truthful Market tariff, hosted endpoint, test payee and Budget eligibility. First proof is a signed devnet charge for a cited Market memo. |

### Builder handoff

Use: “Begin as builder on issue N. Recheck claims, upstream proof and owned paths. Report the accepted scenario, first verification command and remaining owner decisions. Use one branch for this outcome.” Finish with the journal checkpoint and the next unblocked action.

### Reviewer handoff

Use: “Review PR P at SHA S for issue N. Read the live scenario and relevant sources. Compare the full diff, rerun the positive and negative checks, and post findings with evidence. Identify what you could not verify. Leave the builder's branch untouched.” A spec-only review can start with the issue and its revision/digest before a PR exists.

**First external deadline:** Analyst form by 13 Dec, 10:59 am Sydney. Feature freeze after 10 Dec and submission target 15 Dec. The [journal](../docs/JOURNAL.md) and [retrospective](../docs/RETROSPECTIVES.md) record the design pass and outstanding decisions.
