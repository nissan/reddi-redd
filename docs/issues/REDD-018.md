# [REDD-018] Submit Reddi-REDD to the Solana dApp Store and record the review outcome

[GitHub issue #23](https://github.com/nissan/reddi-redd/issues/23) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. A dApp Store listing makes Reddi-REDD discoverable to Seeker owners, but only matters if a reviewer can run it without insider help.

## User story
As the owner, I want Reddi-REDD submitted to the Solana dApp Store so Seeker users can find it and judges can see a mobile distribution path.

## Use case · UC-018
Owner-led publication through the [Publisher Portal](https://docs.solanamobile.com/dapp-store/submit-new-app):
1. Create the publisher account and profile, then complete KYC (individual) or KYB (organisation). No dApp can be added until approval; processing time is not published.
2. Connect a new, dedicated publisher wallet with a small amount of SOL. It is required for every future release, so its custody is recorded. Minting the App NFT and each release require wallet approvals; the owner sets the SOL ceiling first.
3. Publish a public website about the app, a terms of service page and a privacy policy page, each on its own public HTTPS URL. Unreachable or off-topic pages are the common rejection reasons.
4. Prepare listing assets: 512×512 icon with a solid background, 1200×600 banner, 4–8 screenshots, description and review notes.
5. Add the dApp with the package name that exactly matches the #22 application ID, mint the App NFT, upload the signed release APK and approve every signing prompt.
6. Record the review outcome. Review is first-come, usually 3–4 business days (the FAQ says 3–5); an approved app goes live immediately.

**Reviewer access.** The app runs on devnet with test USDC. Review notes explain the devnet labels and give the reviewer a working path: a pre-funded devnet Budget or test credentials, with no mainnet funds needed. Whether the store lists a devnet-only app is not stated in the public docs; treat it as an open risk and record the reviewer's answer.

## Preconditions and dependencies
#22 provides the signed APK. Owner actions: identity check, wallet funding, legal pages and the submission itself.

**Target window (Sydney)** · Start KYC now. Submit by Thu 10 Dec so a 3–4 business-day review can finish before the 16 Dec 10:59 AEDT hackathon cutoff. Listing is not a hackathon requirement.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Submit Reddi-REDD to the Solana dApp Store

  @SC-018-01
  Scenario: Publisher is ready before submission
    Given an approved KYC or KYB, a dedicated publisher wallet within the owner's SOL ceiling and public website, terms and privacy URLs
    When the owner adds the dApp
    Then the portal accepts the links and mints the App NFT, and the explorer link is recorded

  @SC-018-02
  Scenario: Submit the first release
    Given the signed APK whose application ID equals the registered package name
    When the owner submits the release and approves every signing prompt
    Then the portal shows the release in review and the submission time is recorded

  @SC-018-03
  Scenario: A reviewer can test without crypto knowledge
    Given the review notes and the supplied devnet test path
    When a reviewer follows them on an Android device
    Then they reach a brief with receipts without spending real funds

  @SC-018-04
  Scenario: Review is late or rejected
    Given no approval before the hackathon cutoff, or a rejection
    When the hackathon entry is finalised in #13
    Then the entry links the sideloadable APK and records the review status
    And the web submission is unaffected
```

## Plan → Design → Build → Review → Deploy → Verify
- [ ] **Plan** · Owner starts KYC/KYB and decides publisher identity, wallet and SOL ceiling.
- [ ] **Design** · Draft legal pages, listing copy, assets and review notes; check them against the portal's link checks.
- [ ] **Build** · Produce the assets and pages; keep the publisher wallet and keystore out of the repository.
- [ ] **Review** · Builder and owner check copy for accurate network labels and no partnership claims.
- [ ] **Deploy** · Owner submits under their authority; record App NFT and release transaction links.
- [ ] **Verify** · Record the review email outcome and, if approved, install from the dApp Store on a device.

## Research · 5 December 2026
[Submit a new app](https://docs.solanamobile.com/dapp-store/submit-new-app) · [Publishing checklist](https://docs.solanamobile.com/dapp-store/checklist) · [FAQ](https://docs.solanamobile.com/get-started/faq). The full Publisher Policy (`solanamobile.com/publisher-policy-web`) could not be read from the research environment and must be read by the owner before submission.

## Status
Readiness: Blocked — owner actions (identity check, wallet, legal pages, submission) and #22. Optional mobile scope outside the hackathon critical path.

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)


---
_Generated by [Claude Code](https://claude.ai/code)_
