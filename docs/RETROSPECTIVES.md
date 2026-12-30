# Retrospectives and follow-through

Review each completed, blocked or failed delivery cycle. Track the hypothesis, baseline, one change, outcome, quality floor, evidence, intervention, elapsed time, retries and cost where available. Note confounders. Choose KEEP, REVERT or HOLD, name the owner and next measurement, and link it to an outcome. A future session records what happened on the same thread.

## 4 December 2026 · planning and design cycle

| Observation | Decision | Follow-up and test |
|---|---|---|
| The backlog existed while a fresh checkout contained zero startup files. Issue creation alone missed the cross-model handoff. | **KEEP** a fresh-checkout replay as part of bootstrap acceptance. | #2 bootstrap builder runs the delivery check and verifies both model entry paths against the candidate. A new session should find the same issue, acceptance scenario, blocking evidence and next action without prior chat. A real second-model/user run remains to be observed. |
| Inspecting RAP source before implementation exposed a 15 vs 1,000 micro-USDC discrepancy. | **KEEP** the small tariff fixture ahead of registration. | #14 builder records stock meter, intended charge, signed receipt and amount posted. Revisit when actual results or approved tariff change. |
| The model selections have documentation and role rationale but no comparative run on the same evidence packs. | **HOLD** routing changes. | #8 evaluator compares low and medium on pinned packs, holding evidence and prompt constant. Require correct abstention, valid citations and zero unsupported numerical claims. Record cost and latency. Roll back any tier that fails the quality floor. |

Baseline includes 16 filed issues and no product runs in this repo at audit. Time, token cost and independent user preference for this round were not recorded. Treat future measurements as a new baseline. Review these actions on #2 acceptance, the first #14 fixture and the first #8 comparison respectively.

## 31 December 2026 · round end: Long Tail entry submitted, project parked

The entry was submitted on 13 December from `a039f3b`. The round-end review, with KEEP decisions, what went wrong, the owner decisions to preserve and the open issues, is in [retrospectives/2026-12-long-tail-closeout.md](retrospectives/2026-12-long-tail-closeout.md). Follow-ups that belong to the payment rail were filed on the Reddi Agent Protocol roadmap under [epic #1535](https://github.com/nissan/reddi-agent-protocol/issues/1535). The three actions from 4 December stand as recorded: the fresh-checkout replay and the tariff fixture were kept; the model comparison in #8 was never run and stays HOLD.
