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
import { LOGO, ROLE, type FlowState, type Hop, type NodeId, type NodeState, type Tone } from "../lib/client/flow.ts";

type Vec = [number, number, number];

/**
 * Every label renders into the scene's own wrapper. Left to find its target itself,
 * drei's Html can mount its first label before the canvas is attached and leave it
 * empty; a fixed portal avoids that.
 */
const Portal = createContext<RefObject<HTMLDivElement | null> | null>(null);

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

function Agent({ id, node }: { id: NodeId; node: NodeState }) {
  const mat = useStatusColour(node.status);
  const ring = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ring.current) ring.current.rotation.z += dt * (node.status === "busy" ? 3 : 0.4);
  });
  return (
    <group position={NODES[id].pos}>
      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.35}>
        <mesh>
          <sphereGeometry args={[0.36, 48, 48]} />
          <meshStandardMaterial ref={mat} roughness={0.25} metalness={0.4} toneMapped={false} />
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

function Hub({ node }: { node: NodeState }) {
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
      <Sparkles count={40} scale={2.2} size={2} speed={0.4} color="#9b7bff" opacity={0.6} />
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
function Packet({ hop }: { hop: Hop }) {
  const link = linkOf(hop);
  const mesh = useRef<THREE.Mesh>(null);
  const ripple = useRef<THREE.Mesh>(null);
  const t0 = useRef<number | null>(null);
  const colour = TONE[hop.tone];
  const DURATION = 0.9;
  useFrame(({ clock }) => {
    if (!link || !mesh.current) return;
    if (t0.current === null) t0.current = clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - t0.current) / DURATION);
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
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
      <Trail width={1.1} length={5} color={colour} attenuation={(w) => w * w}>
        <mesh ref={mesh} position={CURVES[link.id].getPoint(link.reverse ? 1 : 0)}>
          <sphereGeometry args={[0.1, 24, 24]} />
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
  const link = hop ? linkOf(hop) : null;
  const at = link ? CURVES[link.id].getPoint(0.5) : null;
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

/** The reader's browser (#87): a screen that lights up when the Researcher hands it the composed brief. */
function Screen({ node }: { node: NodeState }) {
  const glow = useStatusColour(node.status === "done" ? "done" : "idle");
  const frame = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (frame.current) frame.current.rotation.y = -0.35 + Math.sin(clock.elapsedTime * 0.6) * 0.06;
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
  useFrame(({ camera, clock, size }) => {
    const t = clock.elapsedTime;
    // Narrow screens pull the camera back so all seven nodes stay in frame.
    const z = 8.4 * Math.max(1, 1.6 / (size.width / size.height));
    camera.position.z += (z - camera.position.z) * 0.08;
    camera.position.x += (Math.sin(t * 0.12) * 1.1 - camera.position.x) * 0.02;
    camera.position.y += (Math.cos(t * 0.09) * 0.45 + 0.3 - camera.position.y) * 0.02;
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function FlowScene({ state, current, animKey }: { state: FlowState; current: Hop | null; animKey: number }) {
  const active = current ? linkOf(current) : null;
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <div className="flow3d" role="img" aria-label="Agent flow, 3D" ref={wrap}>
      <Portal.Provider value={wrap}>
      <Canvas camera={{ position: [0, 0.3, 8.4], fov: 50 }} dpr={[1, 2]} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <color attach="background" args={["#070b18"]} />
        <fog attach="fog" args={["#070b18", 9, 18]} />
        <ambientLight intensity={0.35} />
        <pointLight position={[0, 0, 3]} intensity={18} color="#9b7bff" />
        <directionalLight position={[4, 6, 5]} intensity={1.1} />
        <Stars radius={40} depth={30} count={1800} factor={3} saturation={0} fade speed={0.6} />
        {LINKS.map((id) => (
          <Link key={id} id={id} active={active?.id === id} {...(current ? { tone: current.tone } : {})} />
        ))}
        <Hub node={state.nodes.hub} />
        <Card id="hub" node={state.nodes.hub} />
        {(["market", "liquidity", "safety", "composer"] as const).map((id) => (
          <Agent key={id} id={id} node={state.nodes[id]} />
        ))}
        <DataSource node={state.nodes.coingecko} />
        <Vault node={state.nodes.solana} />
        <Screen node={state.nodes.browser} />
        {current && <Packet key={animKey} hop={current} />}
        <HopLabel hop={current} animKey={animKey} />
        <CameraDrift />
        <EffectComposer>
          <Bloom mipmapBlur luminanceThreshold={0.25} intensity={1.15} radius={0.7} />
          <Vignette eskil={false} offset={0.2} darkness={0.75} />
        </EffectComposer>
      </Canvas>
      </Portal.Provider>
    </div>
  );
}
