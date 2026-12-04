# [REDD-015] Register the approved mainnet provider set and prove Budget eligibility before a paid run

[GitHub issue #16](https://github.com/nissan/reddi-redd/issues/16) · Generated from the versioned issue readback.

## Founding hypothesis
H1 in #1 requires each paid service to be discoverable, independently attributable and bounded by real reserved USDC.

## User story
As an operator, I want to activate only mainnet providers whose ADL, Budget listing and enforced bill agree so a paid demo can run with auditable costs.

## Use case · UC-015
After the four devnet role proofs and #10, stage distinct mainnet provider profiles and activation records. A 4 Dec read of the production directory found nine entries: Humaniser, Writing Style and Script Writer in USDC, SOL and AUDD. The first documented 5 USDC Budget paid Humaniser and Writing Style; Script Writer's listing alone is a different level of evidence. None of the nine is a REDD agent. Mainnet uses the pooled Budget path. Direct per-call launch is separately tracked in RAP #1316. The four REDD actors each need their own mainnet payee and registration, separate from devnet.

**Bindings.** Pin `solana-mainnet-beta`, verify genesis and the deployed V1 program `DcfW3CxtZ6GnDU9xgA3sB7X4iFSvKRneYJ2Kvgdj5Ucu` (build 83045ee, deploy slot 477141373). Use mainnet USDC mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`. Current mainnet USDC listings showed empty acceptedJudges and the documented first Budget was judge-free. Determine and disclose actual judge policy before commitment. Separate payees, funded SOL fee accounts, ledgers/sweeps, upstream key with hard cap and a kill switch. Verify read-only readiness of relay, program pause, registry and provider health at execution time.

**Activation.** For Market, Liquidity, Safety and Composer record proposed alias, public payee, account/PDA, ADL URL/digest, kit version, rate card, supported model and immutable release identifier, funded maximum and operator. Use ADL and registration dry-runs first. The kit documents 0.01 SOL burn per new wallet plus rent and transactions; four new wallets imply a 0.04 SOL burn before rent/fees. Verify the installed version/current amounts and obtain an explicit per-network spend ceiling before any signing or launch. Existing records are reused. After authorised registration, read back each on-chain record and listing; confirm the separate Budget selector configuration, live ADL parity, mint and accepted judge, then hand the proven quartet to #12. Do not repurpose RAP's existing writing payees as REDD specialists.

## Draft Gherkin
```gherkin
Feature: Activate only eligible paid providers
  Scenario: Admission with complete proof
    Given four approved network-specific roles have matching registry, ADL, Budget directory and on-chain allowlist identities
    When the operator rehearses a quote within its funded caps
    Then the activation record lists four distinct mainnet payees and the available reservation for each

  Scenario: Halt before an irreversible action
    Given a mismatched mint, unknown fee ceiling, unproved tariff or missing owner approval
    When activation is requested
    Then no registration transaction or paid inference starts and the missing evidence is reported
```

## Plan → Design → Build → Review → Deploy → Verify
Prepare the records while devnet is being tested. Review the exact candidate, staged doctor output and fee estimate. Under owner authority deploy/register, check directory admission, then verify the first authorised Budget in #12. Use explorer links for registrations, reservations and actual payouts separately.

## Status
Readiness: Blocked — depends on REDD-013, REDD-014, #10, hosted providers, public payees and owner-authorised mainnet charges. The existing protocol deployment and other providers’ payouts have been documented.

[Production directory](https://app.agent-protocol.reddi.tech/api/listings) · [RAP release and first payouts](https://github.com/nissan/reddi-agent-protocol/issues/1212#issuecomment-7401111847) · [RAP direct payment scope](https://github.com/nissan/reddi-agent-protocol/issues/1316) · [Provider kit](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/README.md) · [ADL generator](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/adl.ts) · [Budget directory parity check](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/scripts/check-budget-providers-adl.mjs) · [Metering implementation](https://github.com/nissan/reddi-agent-protocol/blob/7f312820fac0be3bbd47c19dcc8a116a114f1314/packages/provider-kit/src/handler.ts)
