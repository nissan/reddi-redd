# [REDD-050] Assemble video: fill the broken steps with Runway bridge clips

[GitHub issue #120](https://github.com/nissan/reddi-redd/issues/120) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. The Assemble view (#106) plays three pre-rendered clips. Two of them have visible jump cuts where the render skipped a step, which reads as broken rather than polished. Short bridge clips made from the frames on either side of each cut remove the jumps without re-rendering the whole sequence or touching the per-run overlay.

## User story
As a judge watching a run in the Assemble view, I want the robot to build up and power up in one continuous motion, so the demo looks finished.

## Use case · UC-050
1. Owner asked (10 Dec 2026, 13:43 Sydney): "in the assemble video when it plays we can see clear broken steps in the video flow can we fill these in with new fillers using runway videos?" Owner approved spending Runway credits.
2. Scene detection on the merged clips finds two broken steps:
   - A1, assemble.mp4 at 6.54 s: the legs-only core jumps to the full torso with shoulders and forearms.
   - H1, hero.mp4 at about 1.0 to 1.9 s: a flash and two jump cuts from the full body to a chest close-up.
   The cut at 5.54 s in assemble.mp4 is the legs lighting up in a white flash, a deliberate lighting change, and stays.
3. A Runway Seedance 2.5 first-and-last-frame clip bridges each broken step, made from the exact frames either side of the cut (720p, 5 s, the shortest Seedance allows).
4. The bridges are spliced in: assemble frames 0 to 156, then the A1 bridge, then frames 157 to the end; hero frames 0 to 20, then the H1 bridge, then frames 45 to the end. Output stays 1280x720, 24 fps, H.264 yuv420p, faststart, no audio, under about 1.5 MB per file.
5. The posters (assemble.jpg, hero.jpg) are regenerated from the new files. Clip names, the clip-selection logic and the overlay are unchanged.
6. CoinGecko and Solana marks stay outside the video, as in #106.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Continuous Assemble video

  @SC-050-01
  Scenario: No broken step in the assembly
    Given the new assemble.mp4
    When scene detection runs with select='gt(scene,0.08)'
    Then no cut is found at the A1 bridge, and the only remaining cut is the deliberate leg-glow flash

  @SC-050-02
  Scenario: No jump cut in the power-up
    Given the new hero.mp4
    When scene detection runs with select='gt(scene,0.08)'
    Then no cut is found where the H1 jump was

  @SC-050-03
  Scenario: Same clips, same behaviour
    Given a run in the Assemble view
    Then the core loop, assembly and hero shot play in the same order as before, with the same overlay
```

## Plan → Design → Build → Review → Deploy → Verify
- [x] **Plan** · Owner ask 10 Dec; Runway credits approved.
- [x] **Design** · Bridge keyframes and prompts on scratch branch claude/assemble-video-keyframes (scratch/assemble-fillers).
- [ ] **Build** · Two Seedance bridges; ffmpeg splice; new posters.
- [ ] **Review** · Scene detection, contact sheets, size budget, tests and build.
- [ ] **Deploy** · Merge on owner's go; Vercel production.
- [ ] **Verify** · Owner's browser.

## Status
Readiness: Ready — owner ask 10 Dec; scenarios draft for human confirmation. Follows #106 (closed).

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

