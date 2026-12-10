/**
 * Ride the beam (#102): the first-person camera follows the hop's own curve, in the hop's
 * direction, and lands facing the browser screen. Pure maths, no WebGL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { RIDE_HOP_MS, RIDE_TRAVEL_S, homePose, landingPose, rideDelay, rideEase, rideProgress, ridePose, rideTravel, smoothing } from "../lib/client/ride.ts";

const hub = new THREE.Vector3(0, 0, 0);
const coingecko = new THREE.Vector3(0, 2.55, -1.1);
const curve = new THREE.QuadraticBezierCurve3(hub, new THREE.Vector3(0.9, 1.3, 0.35), coingecko);

test("SC-043-02: an outbound ride starts at the Researcher and ends looking at the destination", () => {
  const start = ridePose(curve, 0, false);
  const end = ridePose(curve, 1, false);
  assert.ok(start.position.distanceTo(hub) < 0.4, "camera starts beside the Researcher");
  assert.ok(end.look.distanceTo(coingecko) < 1e-9, "camera ends looking at CoinGecko");
  assert.ok(end.position.distanceTo(coingecko) < start.position.distanceTo(coingecko), "camera has moved towards CoinGecko");
});

test("SC-043-02: a reply rides the same beam back to the Researcher", () => {
  const start = ridePose(curve, 0, true);
  const end = ridePose(curve, 1, true);
  assert.ok(start.position.distanceTo(coingecko) < 0.4, "reply starts at the provider");
  assert.ok(end.look.distanceTo(hub) < 1e-9, "reply ends looking at the Researcher");
});

test("SC-043-02: the camera always looks ahead of where it sits, along the travel direction", () => {
  for (const reverse of [false, true]) {
    let last = -Infinity;
    for (let s = 0; s <= 1; s += 0.1) {
      const pose = ridePose(curve, s, reverse);
      assert.ok(pose.position.distanceTo(pose.look) > 0.1, `camera and target do not coincide at s=${s}`);
      const travelled = reverse ? -pose.look.y : pose.look.y;
      assert.ok(travelled >= last - 1e-9, `look-at point moves forward at s=${s}`);
      last = travelled;
    }
  }
});

test("a vertical beam still gives a finite pose", () => {
  const straight = new THREE.QuadraticBezierCurve3(hub, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 2, 0));
  const pose = ridePose(straight, 0.5, false);
  for (const v of [pose.position, pose.look]) assert.ok([v.x, v.y, v.z].every(Number.isFinite));
});

test("easing is clamped and monotone", () => {
  assert.equal(rideEase(-1), 0);
  assert.equal(rideEase(2), 1);
  assert.equal(rideProgress(0), 0);
  assert.equal(rideProgress(100), 1);
  let last = 0;
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const v = rideEase(t);
    assert.ok(v >= last);
    last = v;
  }
});

test("SC-043-03: the landing faces the browser screen from close up", () => {
  const screen = new THREE.Vector3(4.6, 0, 0.3);
  const pose = landingPose(screen, -0.35, 0.34);
  assert.ok(Math.abs(pose.position.distanceTo(screen) - 0.34) < 1e-9);
  assert.ok(pose.look.equals(screen));
  assert.ok(pose.position.z > screen.z, "camera is in front of the screen, not behind it");
});

test("home pose sits behind the Researcher, looking at it", () => {
  const pose = homePose(hub);
  assert.ok(pose.position.z > 1 && pose.look.equals(hub));
});

test("riding stretches only hop events, and never shortens a delay", () => {
  assert.equal(rideDelay(450, true, true), RIDE_HOP_MS);
  assert.equal(rideDelay(450, true, false), 450);
  assert.equal(rideDelay(450, false, true), 450);
  assert.equal(rideDelay(9000, true, true), 9000);
});

test("smoothing is a fraction in [0, 1)", () => {
  assert.equal(smoothing(0, 5), 0);
  assert.equal(smoothing(-1, 5), 0);
  const f = smoothing(1 / 60, 5);
  assert.ok(f > 0 && f < 1);
});

test("the camera stops short of the destination instead of flying into it", () => {
  for (const reverse of [false, true]) {
    const end = ridePose(curve, 1, reverse);
    const target = reverse ? hub : coingecko;
    assert.ok(end.position.distanceTo(target) > 1.2, `camera keeps its distance (reverse=${reverse})`);
  }
});

test("SC-052-04: 2x and 3x replays shorten each ride; slower replays keep the full ride", () => {
  assert.equal(rideDelay(100, true, true, 2), RIDE_HOP_MS / 2);
  assert.equal(rideDelay(100, true, true, 3), RIDE_HOP_MS / 3);
  assert.equal(rideDelay(100, true, true, 0.25), RIDE_HOP_MS);
  assert.equal(rideTravel(3), RIDE_TRAVEL_S / 3);
  assert.equal(rideTravel(0.5), RIDE_TRAVEL_S);
  // A ride still fits inside its hop at every speed.
  for (const s of [0.25, 0.5, 1, 2, 3]) assert.ok(rideTravel(s) * 1000 < rideDelay(0, true, true, s));
});
