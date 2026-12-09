"use client";
/**
 * The 3D flow view: the same folded run state and current hop as the 2D view,
 * drawn with three.js. Nothing here invents activity: every packet, pulse and
 * colour comes from `state` and `current`, which come from the stored events.
 */
import { Suspense, createContext, useContext, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Html, QuadraticBezierLine, Sparkles, Stars, Trail, useTexture } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { AnimatePresence, motion } from "motion/react";
import * as THREE from "three";
import type { Stamped } from "../src/events.ts";
import { LOGO, ROLE, SPECIALIST, explain, type FlowState, type Hop, type NodeId, type NodeState, type Tone } from "../lib/client/flow.ts";
import { PARTS, ROBOT_SCALE, ROBOT_Z, SLOTS, dockState, type Part } from "../lib/client/assemble.ts";
import { RIDE_FOV, RIDE_TRAVEL_S, homePose, landingPose, rideProgress, ridePose, smoothing } from "../lib/client/ride.ts";

type Vec = [number, number, number];

/**
 * Every label renders into the scene's own wrapper. Left to find its target itself,
 * drei's Html can mount its first label before the canvas is attached and leave it
 * empty; a fixed portal avoids that.
 */
const Portal = createContext<RefObject<HTMLDivElement | null> | null>(null);

/** Riding the beam (#102): the camera is close to the nodes, so their floating cards give way to a flat HUD. */
const Riding = createContext(false);

const NODES: Record<NodeId, { pos: Vec; title: string; sub: string; kind: "hub" | "agent" | "data" | "chain" | "screen" }> = {
  hub: { pos: [0, 0, 0], title: "Researcher", sub: "runs the CoinGecko workflow", kind: "hub" },
  market: { pos: [-3.1, 1.45, -0.5], title: "Market", sub: "specialist agent", kind: "agent" },
  liquidity: { pos: [-3.1, -1.45, 0.5], title: "Liquidity", sub: "specialist agent", kind: "agent" },
  safety: { pos: [3.1, 1.45, -0.5], title: "Safety", sub: "specialist agent", kind: "agent" },
  composer: { pos: [3.1, -1.45, 0.5], title: "Composer", sub: "writes the summary", kind: "agent" },
  coingecko: { pos: [0, 2.55, -1.1], title: "CoinGecko API", sub: "evidence source", kind: "data" },
  solana: { pos: [0, -2.55, -0.3], title: "Solana", sub: "Budget escrow", kind: "chain" },
  browser: { pos: [4.6, 0, 0.3], title: "Your browser", sub: "waits for the brief", kind: "screen" },
};

const LINKS = (Object.keys(NODES) as NodeId[]).filter((id) => id !== "hub");

export const TONE: Record<Tone, string> = { info: "#5aa9ff", ok: "#3ccf91", pay: "#f5b942", fail: "#ff5d6c" };
/** Amber for a checker catch: the agent answered and the checker did its job; red stays for failure. */
export const CAUGHT = "#ff9f43";
const STATUS: Record<NodeState["status"], string> = { idle: "#46527c", busy: TONE.info, done: TONE.ok, caught: CAUGHT, failed: TONE.fail };

/** The control point that bends a link outwards, so links read as arcs, not spokes. */
function midpoint(to: NodeId): THREE.Vector3 {
  const end = new THREE.Vector3(...NODES[to].pos);
  const bend = end.clone().multiplyScalar(0.5);
  bend.z += 0.9;
  bend.y += to === "coingecko" || to === "solana" ? 0 : Math.sign(end.y) * 0.35;
  bend.x += to === "coingecko" || to === "solana" ? 0.9 : 0;
  return bend;
}

const CURVES = Object.fromEntries(
  LINKS.map((id) => [id, new THREE.QuadraticBezierCurve3(new THREE.Vector3(...NODES.hub.pos), midpoint(id), new THREE.Vector3(...NODES[id].pos))]),
) as Record<Exclude<NodeId, "hub">, THREE.QuadraticBezierCurve3>;

function linkOf(h: Hop): { id: Exclude<NodeId, "hub">; reverse: boolean } | null {
  if (h.from === "hub" && h.to !== "hub") return { id: h.to, reverse: false };
  if (h.to === "hub" && h.from !== "hub") return { id: h.from, reverse: true };
  return null;
}

function Link({ id, active, tone }: { id: Exclude<NodeId, "hub">; active: boolean; tone?: Tone }) {
  const ref = useRef<{ material: { dashOffset: number } } | null>(null);
  useFrame((_, dt) => {
    if (active && ref.current) ref.current.material.dashOffset -= dt * 2.2;
  });
  const c = CURVES[id];
  return (
    <QuadraticBezierLine
      // drei types the ref as Line2; only the dash offset is touched here.
      ref={ref as never}
      start={c.v0}
      mid={c.v1}
      end={c.v2}
      color={active && tone ? TONE[tone] : "#2c3760"}
      lineWidth={active ? 3.2 : 1.4}
      dashed={active}
      dashSize={0.25}
      gapSize={0.12}
      transparent
      opacity={active ? 1 : 0.7}
    />
  );
}

function Card({ id, node }: { id: NodeId; node: NodeState }) {
  const portal = useContext(Portal);
  const riding = useContext(Riding);
  if (riding) return null;
  const def = NODES[id];
  const below = def.kind === "chain" || id === "liquidity" || id === "composer";
  return (
    <Html {...(portal ? { portal: portal as RefObject<HTMLElement> } : {})} position={[0, below ? -0.78 : def.kind === "hub" ? 1.12 : 0.78, 0]} center distanceFactor={7.5} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div className={`node-card status-${node.status} ${below ? "card-below" : "card-above"} ${ROLE[id] ? `role-${ROLE[id]!.kind}` : ""}`}>
        {ROLE[id] && <div className={`node-card-tag tag-${ROLE[id]!.kind}`}>{ROLE[id]!.tag}</div>}
        <div className="node-card-title">{LOGO[id] && <img src={LOGO[id]} alt="" className="node-card-logo" />}{def.title}</div>
        <div className="node-card-sub">{node.lines[0] ?? def.sub}</div>
        {node.lines.slice(1, 3).map((l, i) => (
          <div key={i} className="node-card-line">{l}</div>
        ))}
      </div>
    </Html>
  );
}

/** A flat brand mark facing the camera, loaded as a texture. */
function Logo({ url, size, position, rotation }: { url: string; size: number; position: Vec; rotation?: Vec }) {
  const tex = useTexture(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

/** The emissive colour eases towards the node's status colour; busy nodes breathe. */
function useStatusColour(status: NodeState["status"]) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const target = useMemo(() => new THREE.Color(STATUS[status]), [status]);
  useFrame(({ clock }, dt) => {
    const m = mat.current;
    if (!m) return;
    m.emissive.lerp(target, Math.min(1, dt * 4));
    m.color.lerp(target, Math.min(1, dt * 4));
    const base = status === "idle" ? 0.35 : 1.4;
    m.emissiveIntensity = status === "busy" ? base + Math.sin(clock.elapsedTime * 5) * 0.6 : base;
  });
  return mat;
}

/** Each specialist's own emblem (#102 follow-up), so the four read as different agents up close. */
function Emblem({ role, mat }: { role: keyof typeof SPECIALIST; mat: RefObject<THREE.MeshStandardMaterial | null> }) {
  const colour = SPECIALIST[role].colour;
  const m = <meshStandardMaterial ref={mat} color={colour} emissive={colour} roughness={0.3} metalness={0.35} toneMapped={false} />;
  const ink = <meshBasicMaterial color="#141a33" toneMapped={false} />;
  switch (role) {
    case "market": // a rising bar chart
      return (
        <group>
          {[0.22, 0.36, 0.52].map((h, i) => (
            <mesh key={i} position={[-0.15 + i * 0.15, -0.26 + h / 2, 0]}>
              <boxGeometry args={[0.11, h, 0.11]} />
              {m}
            </mesh>
          ))}
        </group>
      );
    case "liquidity": // a pool with a drop falling into it
      return (
        <group>
          <mesh rotation={[Math.PI / 2.3, 0, 0]} position={[0, -0.12, 0]}>
            <torusGeometry args={[0.24, 0.06, 16, 48]} />
            {m}
          </mesh>
          <mesh position={[0, 0.13, 0]} scale={[1, 1.25, 1]}>
            <sphereGeometry args={[0.1, 24, 24]} />
            {m}
          </mesh>
          <mesh position={[0, 0.27, 0]}>
            <coneGeometry args={[0.07, 0.14, 24]} />
            {m}
          </mesh>
        </group>
      );
    case "safety": // a shield badge
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.08, 6]} />
            {m}
          </mesh>
          <mesh position={[0, 0, 0.045]}>
            <planeGeometry args={[0.07, 0.3]} />
            {ink}
          </mesh>
          <mesh position={[0, 0.03, 0.046]}>
            <planeGeometry args={[0.24, 0.07]} />
            {ink}
          </mesh>
        </group>
      );
    case "composer": // a written page
      return (
        <group rotation={[0, 0, -0.12]}>
          <mesh>
            <boxGeometry args={[0.36, 0.46, 0.03]} />
            {m}
          </mesh>
          {[0.13, 0.03, -0.07, -0.17].map((y, i) => (
            <mesh key={i} position={[-0.02 + (i === 3 ? -0.05 : 0), y, 0.017]}>
              <planeGeometry args={[i === 3 ? 0.16 : 0.26, 0.035]} />
              {ink}
            </mesh>
          ))}
        </group>
      );
  }
}

function Agent({ id, node }: { id: keyof typeof SPECIALIST; node: NodeState }) {
  const halo = useStatusColour(node.status);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const ring = useRef<THREE.Mesh>(null);
  const spin = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    if (ring.current) ring.current.rotation.z += dt * (node.status === "busy" ? 3 : 0.4);
    if (spin.current) spin.current.rotation.y = Math.sin(clock.elapsedTime * 0.7 + id.length) * 0.45;
    if (mat.current) {
      const base = node.status === "idle" ? 0.25 : node.status === "done" ? 0.75 : 0.5;
      mat.current.emissiveIntensity = node.status === "busy" ? 0.6 + Math.sin(clock.elapsedTime * 5) * 0.35 : base;
    }
    // The halo carries the status colour; keep it faint so the emblem's own colour reads.
    if (halo.current) {
      halo.current.transparent = true;
      halo.current.opacity = node.status === "idle" ? 0.1 : 0.22;
      halo.current.depthWrite = false;
    }
  });
  return (
    <group position={NODES[id].pos}>
      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.35}>
        <group ref={spin}>
          <Emblem role={id} mat={mat} />
        </group>
        <mesh>
          <sphereGeometry args={[0.44, 32, 32]} />
          <meshStandardMaterial ref={halo} roughness={0.4} transparent opacity={0.15} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[0.56, 0.018, 12, 96]} />
          <meshBasicMaterial color={STATUS[node.status]} transparent opacity={node.status === "idle" ? 0.3 : 0.85} toneMapped={false} />
        </mesh>
      </Float>
      <Card id={id} node={node} />
    </group>
  );
}

function Hub({ node, lite }: { node: NodeState; lite: boolean }) {
  const shell = useRef<THREE.Mesh>(null);
  const core = useStatusColour(node.status);
  useFrame((_, dt) => {
    if (!shell.current) return;
    shell.current.rotation.y += dt * (node.status === "busy" ? 0.8 : 0.25);
    shell.current.rotation.x += dt * 0.15;
  });
  return (
    <group>
      <mesh>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial ref={core} flatShading roughness={0.3} metalness={0.5} toneMapped={false} />
      </mesh>
      <mesh ref={shell}>
        <icosahedronGeometry args={[0.72, 1]} />
        <meshBasicMaterial color="#9b7bff" wireframe transparent opacity={0.45} toneMapped={false} />
      </mesh>
      <Sparkles count={lite ? 16 : 40} scale={2.2} size={2} speed={0.4} color="#9b7bff" opacity={0.6} />
    </group>
  );
}

function DataSource({ node }: { node: NodeState }) {
  const coin = useRef<THREE.Group>(null);
  const mat = useStatusColour(node.status === "done" ? "busy" : node.status);
  useFrame((_, dt) => {
    if (coin.current) coin.current.rotation.y += dt * 0.9;
  });
  return (
    <group position={NODES.coingecko.pos}>
      <group ref={coin}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.38, 0.38, 0.09, 64]} />
          <meshStandardMaterial ref={mat} metalness={0.8} roughness={0.25} toneMapped={false} />
        </mesh>
        <Suspense fallback={null}>
          <Logo url={LOGO.coingecko!} size={0.62} position={[0, 0, 0.05]} />
          <Logo url={LOGO.coingecko!} size={0.62} position={[0, 0, -0.05]} rotation={[0, Math.PI, 0]} />
        </Suspense>
      </group>
      <Card id="coingecko" node={node} />
    </group>
  );
}

function Vault({ node }: { node: NodeState }) {
  const ring = useRef<THREE.Mesh>(null);
  const open = node.status === "busy";
  const target = new THREE.Color(open ? TONE.pay : node.status === "idle" ? "#7f6bd6" : STATUS[node.status]);
  useFrame(({ clock }, dt) => {
    if (!ring.current) return;
    ring.current.rotation.z += dt * (open ? 1.2 : 0.2);
    const m = ring.current.material as THREE.MeshBasicMaterial;
    m.color.lerp(target, Math.min(1, dt * 4));
    m.opacity = open ? 0.75 + Math.sin(clock.elapsedTime * 3) * 0.2 : 0.7;
  });
  return (
    <group position={NODES.solana.pos}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.62, 0.72, 0.16, 6]} />
        <meshStandardMaterial color="#2f3d78" metalness={0.55} roughness={0.3} emissive={open ? TONE.pay : "#9b7bff"} emissiveIntensity={open ? 0.45 : 0.18} />
      </mesh>
      <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.1]}>
        <torusGeometry args={[0.86, 0.025, 12, 6]} />
        <meshBasicMaterial transparent toneMapped={false} />
      </mesh>
      <Suspense fallback={null}>
        <Logo url={LOGO.solana!} size={0.6} position={[0, 0, 0.1]} />
      </Suspense>
      <Card id="solana" node={node} />
    </group>
  );
}

/** One glowing packet per hop, travelling the link in the hop's direction, then a ripple where it lands. */
function Packet({ hop, ride }: { hop: Hop; ride: boolean }) {
  const link = linkOf(hop);
  const mesh = useRef<THREE.Mesh>(null);
  const ripple = useRef<THREE.Mesh>(null);
  const t0 = useRef<number | null>(null);
  const colour = TONE[hop.tone];
  const DURATION = ride ? RIDE_TRAVEL_S : 0.9;
  useFrame(({ clock }) => {
    if (!link || !mesh.current) return;
    if (t0.current === null) t0.current = clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - t0.current) / DURATION);
    const eased = ride ? rideProgress(clock.elapsedTime - t0.current) : t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    mesh.current.position.copy(CURVES[link.id].getPoint(link.reverse ? 1 - eased : eased));
    mesh.current.visible = t < 1;
    if (ripple.current) {
      const r = Math.max(0, (clock.elapsedTime - t0.current - DURATION) / 0.7);
      ripple.current.visible = t >= 1 && r < 1;
      ripple.current.scale.setScalar(0.4 + r * 1.6);
      (ripple.current.material as THREE.MeshBasicMaterial).opacity = 1 - r;
    }
  });
  if (!link) return null;
  const land = NODES[link.reverse ? "hub" : link.id].pos;
  return (
    <>
      <Trail width={ride ? 0.25 : 1.1} length={ride ? 2 : 5} color={colour} attenuation={(w) => w * w}>
        <mesh ref={mesh} position={CURVES[link.id].getPoint(link.reverse ? 1 : 0)}>
          {ride ? <octahedronGeometry args={[0.04, 0]} /> : <sphereGeometry args={[0.1, 24, 24]} />}
          <meshBasicMaterial color={colour} toneMapped={false} />
        </mesh>
      </Trail>
      <mesh ref={ripple} position={land} visible={false}>
        <ringGeometry args={[0.55, 0.62, 64]} />
        <meshBasicMaterial color={colour} transparent side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </>
  );
}

function HopLabel({ hop, animKey }: { hop: Hop | null; animKey: number }) {
  const portal = useContext(Portal);
  const riding = useContext(Riding);
  const link = hop ? linkOf(hop) : null;
  const at = link ? CURVES[link.id].getPoint(0.5) : null;
  if (riding) return null;
  return (
    <Html {...(portal ? { portal: portal as RefObject<HTMLElement> } : {})} position={at ?? [0, 0, 0]} center zIndexRange={[40, 30]} style={{ pointerEvents: "none" }}>
      <AnimatePresence mode="wait">
        {hop && at && (
          <motion.div
            key={animKey}
            className={`hop-chip chip-${hop.tone}`}
            initial={{ opacity: 0, y: 8, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
          >
            {hop.label.length > 70 ? hop.label.slice(0, 69) + "…" : hop.label}
          </motion.div>
        )}
      </AnimatePresence>
    </Html>
  );
}

const SCREEN_YAW = -0.35;

/** The reader's browser (#87): a screen that lights up when the Researcher hands it the composed brief. */
function Screen({ node, still }: { node: NodeState; still: boolean }) {
  const glow = useStatusColour(node.status === "done" ? "done" : "idle");
  const frame = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    // Held square while riding, so the landing meets the screen head on.
    if (frame.current) frame.current.rotation.y = SCREEN_YAW + (still ? 0 : Math.sin(clock.elapsedTime * 0.6) * 0.06);
  });
  const lines = node.status === "done" ? [0.16, 0.02, -0.12] : [];
  return (
    <group position={NODES.browser.pos}>
      <group ref={frame}>
        <mesh>
          <boxGeometry args={[1.05, 0.72, 0.06]} />
          <meshStandardMaterial color="#1b2448" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.03, 0.035]}>
          <planeGeometry args={[0.95, 0.56]} />
          <meshStandardMaterial ref={glow} roughness={0.4} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.3, 0.036]}>
          <planeGeometry args={[0.95, 0.07]} />
          <meshBasicMaterial color="#2c3760" toneMapped={false} />
        </mesh>
        {lines.map((y, i) => (
          <mesh key={i} position={[-0.1 + i * 0.04, y, 0.04]}>
            <planeGeometry args={[0.6 - i * 0.12, 0.05]} />
            <meshBasicMaterial color="#e8fff4" transparent opacity={0.85} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <Card id="browser" node={node} />
    </group>
  );
}

/** A slow drift so the scene feels alive without ever hiding a label. */
function CameraDrift() {
  useFrame(({ camera, clock, size }, dt) => {
    const t = clock.elapsedTime;
    // Narrow screens pull the camera back so all seven nodes stay in frame.
    const z = 8.4 * Math.max(1, 1.6 / (size.width / size.height));
    camera.position.z += (z - camera.position.z) * 0.08;
    camera.position.x += (Math.sin(t * 0.12) * 1.1 - camera.position.x) * 0.02;
    camera.position.y += (Math.cos(t * 0.09) * 0.45 + 0.3 - camera.position.y) * 0.02;
    camera.lookAt(0, 0, 0);
    easeFov(camera, 50, dt);
  });
  return null;
}

function easeFov(camera: THREE.Camera, fov: number, dt: number) {
  if (!(camera instanceof THREE.PerspectiveCamera) || Math.abs(camera.fov - fov) < 0.01) return;
  camera.fov += (fov - camera.fov) * smoothing(dt, 4);
  camera.updateProjectionMatrix();
}

/**
 * Ride the beam (#102): the camera sits on the edge of the active beam, just behind the
 * packet, and travels with it. Keyed by the hop, so each hop starts its own clock. Between
 * hops it settles behind the Researcher; the browser hand-off ends inside the lit screen.
 */
function RideCamera({ hop, look }: { hop: Hop | null; look: RefObject<THREE.Vector3 | null> }) {
  const link = hop ? linkOf(hop) : null;
  const t0 = useRef<number | null>(null);
  const home = useMemo(() => homePose(new THREE.Vector3(...NODES.hub.pos)), []);
  const landing = useMemo(() => {
    const [x, y, z] = NODES.browser.pos;
    return landingPose(new THREE.Vector3(x, y - 0.03, z), SCREEN_YAW, 0.62);
  }, []);
  useFrame(({ camera, clock }, dt) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const elapsed = clock.elapsedTime - t0.current;
    let pose = home;
    let rate = 3;
    if (link) {
      const s = rideProgress(elapsed);
      pose = ridePose(CURVES[link.id], s, link.reverse);
      rate = 9;
      // After arriving at the browser, glide into the screen and stay there.
      if (!link.reverse && link.id === "browser" && elapsed > RIDE_TRAVEL_S) {
        pose = landing;
        rate = 2.2;
      }
    }
    const f = smoothing(dt, rate);
    camera.position.lerp(pose.position, f);
    look.current ??= pose.look.clone();
    look.current.lerp(pose.look, f);
    camera.lookAt(look.current);
    easeFov(camera, RIDE_FOV, dt);
  });
  return null;
}

/** The active beam as a soft tube of light, so a camera riding it can see what it is sitting on. */
function Beam({ id, tone }: { id: Exclude<NodeId, "hub">; tone: Tone }) {
  // A specialist's beam glows in that specialist's colour; the packet on it keeps the hop's tone.
  const colour = id in SPECIALIST ? SPECIALIST[id as keyof typeof SPECIALIST].colour : TONE[tone];
  return (
    <mesh>
      <tubeGeometry key={id} args={[CURVES[id], 64, 0.03, 8, false]} />
      <meshBasicMaterial color={colour} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

const TITLE = Object.fromEntries((Object.keys(NODES) as NodeId[]).map((id) => [id, NODES[id].title])) as Record<NodeId, string>;

/** Who sits at the far end of a hop, as the rider's panel describes them. */
function whoIs(id: NodeId): { name: string; tag: string; job: string; colour?: string } {
  if (id in SPECIALIST) {
    const sp = SPECIALIST[id as keyof typeof SPECIALIST];
    return { name: sp.name, tag: ROLE[id]?.tag ?? "Specialist", job: `It ${sp.job}.`, colour: sp.colour };
  }
  if (id === "coingecko") return { name: "CoinGecko API", tag: "Evidence source", job: "Every figure in the brief cites one of its responses.", colour: "#8dc63f" };
  if (id === "solana") return { name: "Solana", tag: "Payments and on-chain reads", job: "Holds the Budget escrow that pays specialists; mint accounts are read here.", colour: "#9b7bff" };
  if (id === "browser") return { name: "Your browser", tag: "The reader", job: "Receives the composed, checked brief.", colour: "#3ccf91" };
  return { name: "Researcher", tag: "Our agent", job: "Runs the CoinGecko workflow and checks every figure.", colour: "#9b7bff" };
}

/** The far end's name, pinned in the scene so the rider can see who they are flying towards. */
function RideTag({ id }: { id: NodeId }) {
  const portal = useContext(Portal);
  const who = whoIs(id);
  const [x, y, z] = NODES[id].pos;
  return (
    <Html {...(portal ? { portal: portal as RefObject<HTMLElement> } : {})} position={[x, y + 0.72, z]} center zIndexRange={[35, 25]} style={{ pointerEvents: "none" }}>
      <div className="ride-tag" style={{ ["--who" as string]: who.colour }}>
        <span className="ride-tag-dot" aria-hidden="true" />
        {who.name}
      </div>
    </Html>
  );
}

/** What the rider is carrying, where to, who is there and why, as flat text over the canvas (cards would fill the view up close). */
function RideHud({
  hop,
  animKey,
  landed,
  caption,
  far,
  onReadBrief,
}: {
  hop: Hop | null;
  animKey: number;
  landed: boolean;
  caption: string | null;
  far: { id: NodeId; node: NodeState } | null;
  onReadBrief?: (e: React.MouseEvent) => void;
}) {
  const who = far ? whoIs(far.id) : null;
  return (
    <div className="ride-hud">
      <AnimatePresence mode="wait">
        {hop && (
          <motion.div key={animKey} className="ride-hud-hop" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <div className="ride-route">
              {TITLE[hop.from]} <span aria-hidden="true">→</span><span className="sr-only">to</span> {TITLE[hop.to]}
            </div>
            <div className={`hop-chip chip-${hop.tone}`}>{hop.label.length > 90 ? hop.label.slice(0, 89) + "…" : hop.label}</div>
            {caption && <p className="ride-caption">{caption}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {who && far && !landed && (
        <div className="ride-who" style={{ ["--who" as string]: who.colour }}>
          <div className="ride-who-head">
            <span className="ride-tag-dot" aria-hidden="true" />
            <strong>{who.name}</strong>
            <span className="ride-who-tag">{who.tag}</span>
          </div>
          <div className="ride-who-job">{who.job}</div>
          {far.node.lines.length > 0 && <div className="ride-who-state">{far.node.lines.slice(0, 3).join(" · ")}</div>}
        </div>
      )}
      {landed && (
        <motion.a
          href="#brief"
          className="ride-landing"
          onClick={onReadBrief}
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: RIDE_TRAVEL_S + 0.6, type: "spring", stiffness: 300, damping: 24 }}
        >
          <strong>Report ready</strong> · Read the brief ↓
        </motion.a>
      )}
    </div>
  );
}

/**
 * Assemble (#106): one of the specialists as a robot part. It waits at its own spot, powers up
 * and edges in when hired, and flies to its slot on the robot when its answer comes back.
 * A failed part glows red and stays out. Every move follows the folded run state.
 */
function RobotPart({ role, status }: { role: Part; status: NodeState["status"] }) {
  const g = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const ripple = useRef<THREE.Mesh>(null);
  const dockedAt = useRef<number | null>(null);
  const home = useMemo(() => {
    const [x, y, z] = NODES[role].pos;
    return new THREE.Vector3(x / ROBOT_SCALE, y / ROBOT_SCALE, (z - ROBOT_Z) / ROBOT_SCALE);
  }, [role]);
  const slot = useMemo(() => new THREE.Vector3(...SLOTS[role].pos), [role]);
  const tint = useMemo(() => ({ own: new THREE.Color(SPECIALIST[role].colour), fail: new THREE.Color(TONE.fail) }), [role]);
  const dock = dockState(status);
  useFrame(({ clock }, dt) => {
    const obj = g.current;
    if (!obj) return;
    const t = clock.elapsedTime;
    const target = dock === "docked" ? slot : dock === "powering" ? home.clone().lerp(slot, 0.3) : home;
    const f = smoothing(dt, dock === "docked" ? 3.2 : 2.5);
    obj.position.lerp(target, f);
    const scale = dock === "docked" ? SLOTS[role].scale : 1;
    obj.scale.setScalar(obj.scale.x + (scale - obj.scale.x) * f);
    // Loose parts turn; a docked part squares up to face the viewer.
    if (dock === "docked") obj.rotation.y += (0 - obj.rotation.y) * f;
    else obj.rotation.y = Math.sin(t * 0.8 + role.length) * 0.6;
    if (dock !== "docked") obj.position.y += Math.sin(t * 1.6 + role.length) * 0.003;
    if (mat.current) {
      mat.current.emissive.copy(dock === "out" ? tint.fail : tint.own);
      mat.current.emissiveIntensity = dock === "powering" ? 0.7 + Math.sin(t * 7) * 0.4 : dock === "docked" ? 0.85 : dock === "out" ? 0.7 : 0.2;
    }
    // A ring flashes once where the part locks on.
    const arrived = dock === "docked" && obj.position.distanceTo(slot) < 0.08;
    if (arrived && dockedAt.current === null) dockedAt.current = t;
    if (dock !== "docked") dockedAt.current = null;
    if (ripple.current) {
      const r = dockedAt.current === null ? 1 : (t - dockedAt.current) / 0.8;
      ripple.current.visible = r < 1;
      ripple.current.scale.setScalar(0.5 + r * 1.8);
      (ripple.current.material as THREE.MeshBasicMaterial).opacity = 1 - r;
    }
  });
  return (
    <>
      <group ref={g} position={home}>
        <Emblem role={role} mat={mat} />
      </group>
      <mesh ref={ripple} position={SLOTS[role].pos} visible={false}>
        <ringGeometry args={[0.42, 0.5, 48]} />
        <meshBasicMaterial color={SPECIALIST[role].colour} transparent side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
      </mesh>
    </>
  );
}

/** A chest socket that lights when the Researcher has read that source. Labelled in text, not with the brand mark. */
function Socket({ x, colour, lit, label, above }: { x: number; colour: string; lit: boolean; label: string; above: boolean }) {
  const portal = useContext(Portal);
  const disc = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (disc.current) disc.current.opacity = lit ? 0.75 + Math.sin(clock.elapsedTime * 3 + x) * 0.2 : 0.12;
  });
  return (
    <group position={[x, 0.2, 0.29]}>
      <mesh>
        <torusGeometry args={[0.12, 0.022, 12, 40]} />
        <meshStandardMaterial color="#8b93b8" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0, 0.005]}>
        <circleGeometry args={[0.1, 32]} />
        <meshBasicMaterial ref={disc} color={colour} transparent toneMapped={false} />
      </mesh>
      <Html {...(portal ? { portal: portal as RefObject<HTMLElement> } : {})} position={[0, above ? 0.22 : -0.22, 0]} center zIndexRange={[30, 20]} style={{ pointerEvents: "none" }}>
        <div className={`socket-tag${lit ? " socket-lit" : ""}`} style={{ ["--who" as string]: colour }}>{label}</div>
      </Html>
    </group>
  );
}

/** The Researcher as the robot's torso, with the CoinGecko and Solana sockets on its chest plate. */
function Robot({ state }: { state: FlowState }) {
  const core = useStatusColour(state.nodes.hub.status);
  const visor = useRef<THREE.MeshBasicMaterial>(null);
  const burst = useRef<THREE.Mesh>(null);
  const complete = Boolean(state.delivered);
  const since = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (complete && since.current === null) since.current = t;
    if (!complete) since.current = null;
    if (visor.current) visor.current.opacity = complete ? 0.85 + Math.sin(t * 4) * 0.15 : 0;
    if (burst.current) {
      const r = since.current === null ? 1 : (t - since.current) / 1.4;
      burst.current.visible = r < 1;
      burst.current.scale.setScalar(0.6 + r * 4);
      (burst.current.material as THREE.MeshBasicMaterial).opacity = (1 - r) * 0.8;
    }
  });
  const armour = <meshStandardMaterial color="#2a3368" metalness={0.65} roughness={0.3} emissive="#3b2f8f" emissiveIntensity={0.25} />;
  return (
    <group position={[0, 0, ROBOT_Z]} scale={ROBOT_SCALE}>
      <mesh>
        <boxGeometry args={[1.15, 1.0, 0.55]} />
        {armour}
      </mesh>
      <mesh position={[0, 0.44, 0]}>
        <boxGeometry args={[1.7, 0.16, 0.42]} />
        {armour}
      </mesh>
      <mesh position={[0, -0.6, 0]}>
        <boxGeometry args={[0.7, 0.24, 0.42]} />
        {armour}
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <boxGeometry args={[0.5, 0.42, 0.42]} />
        {armour}
      </mesh>
      <mesh position={[0, -0.12, 0.3]}>
        <icosahedronGeometry args={[0.17, 1]} />
        <meshStandardMaterial ref={core} flatShading roughness={0.3} metalness={0.5} toneMapped={false} />
      </mesh>
      <Socket x={-0.33} colour="#8dc63f" lit={state.nodes.coingecko.status !== "idle"} label="CoinGecko API" above />
      <Socket x={0.33} colour="#9b7bff" lit={state.nodes.solana.status !== "idle"} label="Solana" above={false} />
      <mesh position={[0, 0.84, 0.215]}>
        <planeGeometry args={[0.38, 0.08]} />
        <meshBasicMaterial ref={visor} color="#3ccf91" transparent opacity={0} toneMapped={false} />
      </mesh>
      <mesh ref={burst} visible={false}>
        <ringGeometry args={[0.9, 1.0, 64]} />
        <meshBasicMaterial color="#3ccf91" transparent side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
      </mesh>
      {PARTS.map((p) => (
        <RobotPart key={p} role={p} status={state.nodes[p].status} />
      ))}
    </group>
  );
}

export default function FlowScene({
  state,
  current,
  animKey,
  event,
  ride = false,
  assemble = false,
  lite = false,
  onReadBrief,
}: {
  state: FlowState;
  current: Hop | null;
  animKey: number;
  /** The stored event behind `current`, for the ride caption. */
  event?: Stamped | null;
  /** First-person camera that rides each hop's beam (#102). */
  ride?: boolean;
  /** Assemble (#106): the hired agents combine into one robot that delivers the report. */
  assemble?: boolean;
  /** Phones: no post-processing, fewer stars and particles, capped pixel ratio. */
  lite?: boolean;
  onReadBrief?: (e: React.MouseEvent) => void;
}) {
  const active = current ? linkOf(current) : null;
  const wrap = useRef<HTMLDivElement>(null);
  const hud = ride || assemble;
  const landed = hud && current?.to === "browser" && state.nodes.browser.status === "done";
  // Where the rider looks, kept across hops so a new hop turns the head instead of snapping it.
  const look = useRef<THREE.Vector3 | null>(null);
  const farId: NodeId | null = active ? active.id : null;
  const far = farId ? { id: farId, node: state.nodes[farId] } : null;
  const caption = hud && event ? explain(event, state) : null;
  const specialistHop = Boolean(active && active.id in SPECIALIST);
  return (
    <div className="flow3d-shell">
    <div className={`flow3d${ride ? " flow3d-ride" : ""}${assemble ? " flow3d-assemble" : ""}`} role="img" aria-label={ride ? "Agent flow, riding the beam with each data packet" : assemble ? "Agent flow: each hired agent docks onto one robot as its answer arrives" : "Agent flow, 3D"} ref={wrap}>
      <Portal.Provider value={wrap}>
      <Riding.Provider value={hud}>
      <Canvas camera={{ position: [0, 0.3, 8.4], fov: 50 }} dpr={lite ? [1, 1.5] : [1, 2]} gl={{ antialias: !lite, powerPreference: "high-performance" }}>
        <color attach="background" args={["#070b18"]} />
        <fog attach="fog" args={["#070b18", ride ? 6 : 9, 18]} />
        <ambientLight intensity={0.35} />
        <pointLight position={[0, 0, 3]} intensity={18} color="#9b7bff" />
        <directionalLight position={[4, 6, 5]} intensity={1.1} />
        <Stars radius={40} depth={30} count={lite ? 600 : 1800} factor={3} saturation={0} fade speed={ride ? 1.4 : 0.6} />
        {LINKS.filter((id) => !assemble || !(id in SPECIALIST)).map((id) => (
          <Link key={id} id={id} active={active?.id === id} {...(current ? { tone: current.tone } : {})} />
        ))}
        {ride && active && current && <Beam id={active.id} tone={current.tone} />}
        {assemble ? (
          <Robot state={state} />
        ) : (
          <>
            <Hub node={state.nodes.hub} lite={lite} />
            <Card id="hub" node={state.nodes.hub} />
            {(["market", "liquidity", "safety", "composer"] as const).map((id) => (
              <Agent key={id} id={id} node={state.nodes[id]} />
            ))}
          </>
        )}
        <DataSource node={state.nodes.coingecko} />
        <Vault node={state.nodes.solana} />
        <Screen node={state.nodes.browser} still={ride} />
        {current && !(assemble && specialistHop) && <Packet key={animKey} hop={current} ride={ride} />}
        <HopLabel hop={current} animKey={animKey} />
        {hud && farId && <RideTag id={farId} />}
        {ride ? <RideCamera key={animKey} hop={current} look={look} /> : <CameraDrift />}
        {!lite && (
          <EffectComposer>
            <Bloom mipmapBlur luminanceThreshold={0.25} intensity={ride ? 0.9 : 1.15} radius={0.7} />
            <Vignette eskil={false} offset={0.2} darkness={0.75} />
          </EffectComposer>
        )}
      </Canvas>
      </Riding.Provider>
      </Portal.Provider>
    </div>
      {hud && <RideHud hop={current} animKey={animKey} landed={landed} caption={caption} far={far} {...(onReadBrief ? { onReadBrief } : {})} />}
    </div>
  );
}
