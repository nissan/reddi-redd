/**
 * "Ride the beam" (#102): where the first-person camera sits for a hop. Pure maths over
 * the same curves the 3D flow draws, so the camera only ever follows a hop that a
 * stored event produced. Kept free of React so it can be unit tested.
 */
import * as THREE from "three";

/** Seconds the packet takes to travel one beam in ride mode (the fixed view uses 0.9 s). */
export const RIDE_TRAVEL_S = 1.7;
/** Minimum time each hop stays on screen while riding, so the next hop never cuts a ride short. */
export const RIDE_HOP_MS = 2300;
/** Field of view while riding: wider than the overview's 50° for a sense of speed. */
export const RIDE_FOV = 64;

/** How far (as a fraction of the curve) the camera trails the packet and looks ahead of it. */
const LAG = 0.07;
const LEAD = 0.14;
/** Where the camera sits relative to the beam: slightly above and to the side, "on the edge". */
const UP = 0.17;
const SIDE = 0.11;
/** The camera stops this far (scene units) short of the destination and watches the packet land, rather than flying into the node. */
const STOP_DISTANCE = 1.35;

/** The furthest point along the travel direction that is still STOP_DISTANCE from the destination. */
function stopAt(at: (x: number) => THREE.Vector3): number {
  const end = at(1);
  for (let x = 1; x > 0; x -= 0.01) if (at(x).distanceTo(end) >= STOP_DISTANCE) return x;
  return 0;
}

export interface Pose {
  position: THREE.Vector3;
  look: THREE.Vector3;
}

/** Ease in and out, so the packet leaves and arrives gently. Clamped to [0, 1]. */
export function rideEase(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/** Progress along the travel direction after `elapsed` seconds of a hop. */
export function rideProgress(elapsed: number, travel = RIDE_TRAVEL_S): number {
  return rideEase(elapsed / travel);
}

/**
 * The camera pose at progress `s` (0 = leaving, 1 = arrived) along `curve`, travelling
 * from v0 to v2 or, when `reverse`, from v2 back to v0 (a reply returning to the Researcher).
 */
export function ridePose(curve: THREE.Curve<THREE.Vector3>, s: number, reverse: boolean): Pose {
  const at = (x: number) => curve.getPoint(reverse ? 1 - x : x);
  const p = Math.min(1, Math.max(0, s));
  const seat = Math.min(stopAt(at), Math.max(0, p - LAG));
  const behind = at(seat);
  const ahead = at(Math.min(1, p + LEAD));
  // The beam's own direction where the camera sits, to know which side is "the edge".
  const tangent = at(seat + 0.02).sub(behind);
  if (tangent.lengthSq() < 1e-9) tangent.set(0, 0, -1);
  tangent.normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(tangent, up);
  // A beam that runs straight up or down has no horizontal side; lean towards the viewer instead.
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
  side.normalize();
  const position = behind.clone().addScaledVector(up, UP).addScaledVector(side, SIDE);
  return { position, look: ahead };
}

/** Resting pose between hops: just behind and above the Researcher, looking at it. */
export function homePose(hub: THREE.Vector3): Pose {
  return { position: hub.clone().add(new THREE.Vector3(0, 0.55, 2.4)), look: hub.clone() };
}

/**
 * The landing (#87 hand-off): face the browser screen from `distance` along its normal, close
 * enough that the lit screen fills the view. `yaw` is the screen's rotation about Y.
 */
export function landingPose(screen: THREE.Vector3, yaw: number, distance: number): Pose {
  const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  return { position: screen.clone().addScaledVector(normal, distance), look: screen.clone() };
}

/** Delay before the next event while riding: never shorter than one full ride. */
export function rideDelay(baseMs: number, riding: boolean, currentHasHop: boolean, tempo = 1): number {
  return riding && currentHasHop ? Math.max(baseMs, RIDE_HOP_MS / fast(tempo)) : baseMs;
}

/** Faster-than-real replays (2x, 3x) shorten each ride to match; slower ones keep the full ride. */
const fast = (tempo: number) => Math.max(1, tempo);

/** Seconds one hop's ride takes at this replay tempo. */
export function rideTravel(tempo = 1): number {
  return RIDE_TRAVEL_S / fast(tempo);
}

/** Exponential smoothing factor for a frame of `dt` seconds at rate `k` per second. */
export function smoothing(dt: number, k: number): number {
  return 1 - Math.exp(-Math.max(0, dt) * k);
}
