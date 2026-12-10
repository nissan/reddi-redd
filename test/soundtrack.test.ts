/**
 * Soundtrack in every flow view (#109): the track list, and which track is selected.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { TRACKS, nextTrack, pickTrack } from "../lib/client/soundtrack.ts";

test("every listed track is a served file of reasonable size", () => {
  const ids = new Set(TRACKS.map((t) => t.id));
  assert.equal(ids.size, TRACKS.length, "track ids are unique");
  for (const t of TRACKS) {
    const path = `public${t.src}`;
    assert.ok(existsSync(path), `${path} exists`);
    assert.ok(statSync(path).size < 2_500_000, `${path} stays small enough to stream`);
  }
});

test("stored choice wins when that track is available (SC-045-04)", () => {
  assert.equal(pickTrack(TRACKS, "alt")?.id, "alt");
  assert.equal(pickTrack(TRACKS, "instrumental")?.id, "instrumental");
});

test("unknown, missing or unavailable choice falls back to the first available track", () => {
  assert.equal(pickTrack(TRACKS, null)?.id, TRACKS[0]?.id);
  assert.equal(pickTrack(TRACKS, "gone")?.id, TRACKS[0]?.id);
  const onlyInstrumental = TRACKS.filter((t) => t.id === "instrumental");
  assert.equal(pickTrack(onlyInstrumental, "alt")?.id, "instrumental");
});

test("no available track hides the control", () => {
  assert.equal(pickTrack([], "song"), null);
});

test("a finished track is followed by the next one, and the list cycles (SC-045-05)", () => {
  assert.equal(nextTrack(TRACKS, "song")?.id, "alt");
  assert.equal(nextTrack(TRACKS, "alt")?.id, "instrumental");
  assert.equal(nextTrack(TRACKS, "instrumental")?.id, "song");
  const two = TRACKS.filter((t) => t.id !== "alt");
  assert.equal(nextTrack(two, "song")?.id, "instrumental", "skips tracks the server does not have");
  assert.equal(nextTrack(two, "alt")?.id, "song", "an unavailable current track restarts the list");
  assert.equal(nextTrack(TRACKS.slice(0, 1), "song")?.id, "song", "a single track repeats");
  assert.equal(nextTrack([], "song"), null);
});
