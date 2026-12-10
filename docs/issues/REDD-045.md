# [REDD-045] Soundtrack in every flow view: sound on/off and a track picker

[GitHub issue #109](https://github.com/nissan/reddi-redd/issues/109) · Generated from the versioned issue readback.

## Founding hypothesis
Supports H1 in #1. Since #106 replaced the 3D robot with a pre-rendered video, the soundtrack no longer has to line up with any checkpoint of the Assemble view. The music can then accompany every flow view, and the reader can pick the take they like.

## User story
As a judge watching a run, I want to turn music on or off in any flow view (2D, 3D, Ride the beam, Assemble) and switch between the soundtracks, so the demo sounds the way I like without leaving the view.

## Use case · UC-045
1. Owner asked (10 Dec 2026, 12:17 Sydney): sound on and off for the 2D, 3D and Ride the beam tabs as well, and the ability to switch between soundtracks, since the sound no longer correlates with the Assemble video.
2. One sound control sits on the flow stage in every view, including the 2D view shown under reduced motion or without WebGL. It is off until the reader turns it on.
3. A soundtrack picker beside it lists the owner-supplied tracks: Reddi Assemble, Reddi Assemble (alt take) and Reddi Assemble (instrumental). Picking another track while sound is on switches to it from the start. While sound is off, picking only chooses the track for next time.
4. Switching views keeps the music playing; it stops when the reader turns it off or leaves the page.
5. The choice of track is remembered on that browser (localStorage); sound on/off is never remembered, so a new visit is always silent.
6. Tracks with no file on the server are left out; with no track at all the control is hidden.

## Acceptance scenarios · draft for human confirmation
```gherkin
Feature: Soundtrack in every flow view

  @SC-045-01
  Scenario: Sound control in every view
    Given the flow stage in 2D, 3D, Ride the beam or Assemble
    Then a sound control is shown and no sound plays until the reader turns it on

  @SC-045-02
  Scenario: Music continues across views
    Given sound is on in the 3D view
    When the reader switches to Ride the beam
    Then the same track keeps playing

  @SC-045-03
  Scenario: Switch soundtrack
    Given sound is on with Reddi Assemble playing
    When the reader picks the instrumental
    Then the instrumental plays from its start and Reddi Assemble stops

  @SC-045-04
  Scenario: Choice remembered, sound not
    Given the reader picked the alt take and reloads the page
    Then the alt take is selected and sound is off
```

## Plan → Design → Build → Review → Deploy → Verify
- [x] **Plan** · Owner ask 10 Dec.
- [ ] **Design** · Track list and choice helper in lib/client/soundtrack.ts; SoundControl lifted to the flow stage.
- [ ] **Build** · Unit tests for the track list and stored choice; control in every view; two more tracks re-encoded at 96 kbps.
- [ ] **Review** · Every view, reduced motion, phones, missing files.
- [ ] **Deploy** · Merge on owner's go; Vercel production.
- [ ] **Verify** · Owner's browser.

## Status
Readiness: Ready — owner ask 10 Dec; scenarios draft for human confirmation. Follows #106 (closed).

[Delivery tracker](https://github.com/nissan/reddi-redd/issues/1)

