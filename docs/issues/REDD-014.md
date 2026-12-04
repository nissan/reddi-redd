# [REDD-014] Register and discover the four Reddi-REDD providers on devnet

[GitHub issue #15](https://github.com/nissan/reddi-redd/issues/15) · Generated from the versioned issue readback.

## Founding hypothesis
H1 in #1 needs a judge to hire the named specialists using a real delegated devnet Budget.

## User story
As a judge, I want the RAP Budget page and relay to recognise each REDD payee, so I can knowingly delegate to those four agents.

## Use case · UC-014
After #2 and the relevant role contract/pricing evidence in REDD-013, deploy Market first, prove it with #4, then repeat for Liquidity, Safety and Composer. #8 and #11 use the four completed rows. Keep wallets outside the relay. Live inventory on 4 Dec: 7 devnet listings, including the three RAP writing services and four Studio services. No REDD role was listed. Use the dedicated devnet app origin, `solana-devnet`, USDC `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`. Existing devnet providers advertise judge `9Zv4HWNRt5WzSjBkbmJnGPtAT7vrcG8NxTzcd2iGF576`; confirm the actual Budget and registration on this cluster.

**Registration runbook.** For each role supply a unique test-funded signer under operator custody, HTTPS service, durable slice ledger, free-only inference and network-specific config. Run `rap-provider adl --json`, `rap-provider doctor`, then `rap-provider register --dry-run` against the devnet app. The real register command creates the wallet’s on-chain agent record if absent, signs in and upserts its listing. Re-run safely for a partial listing failure after verifying the registry account. Compare the role’s well-known ADL and listing. Listing alone does not populate the Budget selector; verify the operator’s network-specific `BUDGET_USDC_PROVIDERS` entry and matching judge/model/rates via the parity checker. Reuse the existing RAP UI and relay. A missing operator configuration is a named dependency, not permission to edit the RAP repository.

| Provider | Evidence to attach for this network |
|---|---|
| Market | First registration signature or existing account, served ADL digest, listing URL, Budget alias/payee and verified first receipt |
| Liquidity | Same evidence for its own identity and a pool memo |
| Safety | Same evidence for its own identity and a missing-data case |
| Composer | Same evidence for its own identity and composed package |

## Draft Gherkin
```gherkin
Feature: Hire discoverable devnet providers
  Scenario: Recover a partial registration
    Given the public payee already has its devnet registry record but its listing is absent
    When the operator repeats registration and reads the served ADL and directory entry
    Then the existing on-chain identity is reused and its listing matches the role contract

  Scenario: Registration exists but the Budget cannot hire it
    Given a provider appears in the directory but its Budget selector entry is missing or disagrees
    When the judge starts the handoff
    Then REDD identifies the unavailable role before opening a misleading Budget or invoking inference

  Scenario: Complete a four-provider run
    Given four devnet payees agree across registry, hosted ADL, selector and allowlist
    When the agent calls the four aliases through the RAP Budget relay
    Then each charge has its own signed receipt and the devnet close and payout reconcile
```

## Plan → Design → Build → Review → Deploy → Verify
Prepare the Market row first. Review configs, then deploy and register role by role. Attach exact build, network, wallet and registry PDA, command output, ADL digest, listing and explorer links, call and payout evidence, and expected vs observed spend. Fees and rent use test SOL on this branch.

## Status
Readiness: Blocked — needs a runnable REDD provider, passed tariff test, public HTTPS hosting, devnet payee and operator listing configuration. Market activation may be verified independently of the remaining three roles.

[Devnet directory](https://devnet.agent-protocol.reddi.tech/api/listings) · [Devnet lifecycle evidence](https://github.com/nissan/reddi-agent-protocol/issues/1144#issuecomment-7182054559) · [Provider kit](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/README.md) · [ADL generator](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/adl.ts) · [Budget directory parity check](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/scripts/check-budget-providers-adl.mjs) · [Metering implementation](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)
