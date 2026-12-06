"use client";
/**
 * 3D flow view (issue #33): the same folded run state as the SVG view, drawn with
 * react-three-fiber. Agents are glowing orbs that pulse while they work, every hop
 * is a packet flying along an arc with a trail, payments fly as spinning coins, and
 * bloom makes the active path glow. Loaded client-side only; FlowView is the fallback.
 */
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, MeshDistortMaterial, QuadraticBezierLine, Sparkles, Stars, Trail , Float } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import type { FlowState, Hop, NodeId, NodeState, Tone } from "../lib/client/flow.ts";

const TONE: Record<Tone, string> = { info: "#5aa9ff", ok: "#3ccf91", pay: "#f5b942", fail: "#ff5d6c" };
const STATUS: Record<NodeState["status"], string> = { idle: "#46557f", busy: "#5aa9ff", done: "#3ccf91", failed: "#ff5d6c" };

const NODES: Record<NodeId, { pos: [number, number, number]; title: string; sub: string; kind: "hub" | "agent" | "data" | "chain" }> = {
  hub: { pos: [0, 0, 0], title: "Researcher", sub: "orchestrator + RAP Budget", kind: "hub" },
  market: { pos: [-4.2, 1.7, 0.6], title: "Market", sub: "specialist agent", kind: "agent" },
  safety: { pos: [4.2, 1.7, 0.6], title: "Safety", sub: "specialist agent", kind: "agent" },
  liquidity: { pos: [-4.2, -1.7, 0.6], title: "Liquidity", sub: "specialist agent", kind: "agent" },
  composer: { pos: [4.2, -1.7, 0.6], title: "Composer", sub: "writes the summary", kind: "agent" },
  coingecko: { pos: [0, 3.3, -1.2], title: "CoinGecko API", sub: "evidence source", kind: "data" },
  solana: { pos: [0, -3.3, -1.2], title: "Solana", sub: "Budget escrow", kind: "chain" },
};
const SPOKES: NodeId[] = ["market", "liquidity", "safety", "composer", "coingecko", "solana"];

function arc(from: NodeId, to: NodeId) {
  const a = new THREE.Vector3(...NODES[from].pos);
  const b = new THREE.Vector3(...NODES[to].pos);
  const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, 1.6));
  return { a, b, mid, curve: new THREE.QuadraticBezierCurve3(a, mid, b) };
}

function Label({ id, node }: { id: NodeId; node: NodeState }) {
  const n = NODES[id];
  const above = n.kind === "data";
  const y = above ? 0.85 : n.kind === "hub" ? -1.15 : -0.85;
  return (
    <Html position={[0, y, 0]} zIndexRange={[10, 0]}>
      <div className={`n3-label n3-${node.status} ${above ? "n3-above" : ""}`}>
        <b>{n.title}</b>
        <span>{node.lines[0] ?? n.sub}</span>
        {node.lines.slice(1, 3).map((l, i) => (
          <span key={i} className="n3-line">{l}</span>
        ))}
      </div>
    </Html>
  );
}

function AgentOrb({ id, node }: { id: NodeId; node: NodeState }) {
  const ring = useRef<THREE.Mesh>(null);
  const body = useRef<THREE.Group>(null);
  const color = STATUS[node.status];
  useFrame(({ clock }, dt) => {
    if (ring.current) ring.current.rotation.z += dt * (node.status === "busy" ? 2.4 : 0.4);
    if (body.current) {
      const s = node.status === "busy" ? 1 + Math.sin(clock.elapsedTime * 5) * 0.08 : 1;
      body.current.scale.setScalar(s);
    }
  });
  return (
    <group position={NODES[id].pos}>
      <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.35}>
        <group ref={body}>
          <mesh>
            <sphereGeometry args={[0.55, 48, 48]} />
            <MeshDistortMaterial color={color} emissive={color} emissiveIntensity={node.status === "idle" ? 0.15 : 0.9} roughness={0.25} metalness={0.3} distort={node.status === "busy" ? 0.45 : 0.18} speed={node.status === "busy" ? 4 : 1.2} />
          </mesh>
          <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
            <torusGeometry args={[0.85, 0.025, 12, 96]} />
            <meshBasicMaterial color={color} transparent opacity={node.status === "idle" ? 0.25 : 0.85} toneMapped={false} />
          </mesh>
        </group>
      </Float>
      <Label id={id} node={node} />
    </group>
  );
}

function Hub({ node }: { node: NodeState }) {
  const shell = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (shell.current) {
      shell.current.rotation.y += dt * 0.5;
      shell.current.rotation.x += dt * 0.2;
    }
  });
  const color = node.status === "failed" ? TONE.fail : node.status === "done" ? TONE.ok : "#9b7bff";
  return (
    <group>
      <mesh ref={shell}>
        <icosahedronGeometry args={[0.95, 1]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.5, 48, 48]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} roughness={0.2} />
      </mesh>
      <Label id="hub" node={node} />
    </group>
  );
}

function DataSource({ node }: { node: NodeState }) {
  const g = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += dt * 0.8;
  });
  const color = node.status === "failed" ? TONE.fail : "#3ccfc4";
  return (
    <group position={NODES.coingecko.pos}>
      <mesh ref={g}>
        <octahedronGeometry args={[0.6, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={node.status === "idle" ? 0.2 : 0.9} metalness={0.6} roughness={0.2} flatShading />
      </mesh>
      <Sparkles count={node.status === "idle" ? 6 : 24} scale={1.8} size={2.5} speed={0.6} color={color} />
      <Label id="coingecko" node={node} />
    </group>
  );
}

function Vault({ node }: { node: NodeState }) {
  const coin = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, dt) => {
    if (coin.current) coin.current.rotation.y += dt * (node.status === "busy" ? 1.6 : 0.4);
    if (halo.current) {
      const m = halo.current.material as THREE.MeshBasicMaterial;
      m.opacity = node.status === "busy" ? 0.45 + Math.sin(clock.elapsedTime * 3) * 0.25 : node.status === "done" ? 0.25 : 0.08;
    }
  });
  return (
    <group position={NODES.solana.pos}>
      <group ref={coin}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.62, 0.62, 0.16, 64]} />
          <meshStandardMaterial color="#9945ff" emissive="#7a3cff" emissiveIntensity={node.status === "idle" ? 0.25 : 0.9} metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.09]}>
          <torusGeometry args={[0.46, 0.035, 12, 64]} />
          <meshBasicMaterial color="#19fb9b" toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={halo} rotation={[0, 0, 0]}>
        <ringGeometry args={[0.85, 1.05, 64]} />
        <meshBasicMaterial color="#19fb9b" transparent opacity={0.1} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <Label id="solana" node={node} />
    </group>
  );
}

function Spoke({ to, active, tone }: { to: NodeId; active: boolean; tone?: Tone }) {
  const line = useRef<any>(null);
  const { a, b, mid } = useMemo(() => arc("hub", to), [to]);
  useFrame((_, dt) => {
    if (line.current?.material && active) line.current.material.dashOffset -= dt * 2.5;
  });
  return (
    <QuadraticBezierLine
      ref={line}
      start={a}
      end={b}
      mid={mid}
      color={active && tone ? TONE[tone] : "#2e3c66"}
      lineWidth={active ? 3 : 1.2}
      dashed={active}
      dashSize={0.25}
      gapSize={0.12}
      transparent
      opacity={active ? 1 : 0.7}
    />
  );
}

/** One hop: a glowing packet (or a spinning coin for payments) flying along the arc, then a burst at the target. */
function Packet({ hop }: { hop: Hop }) {
  const { curve, b } = useMemo(() => arc(hop.from, hop.to), [hop.from, hop.to]);
  const head = useRef<THREE.Group>(null);
  const burst = useRef<THREE.Mesh>(null);
  const t0 = useRef<number | null>(null);
  const color = TONE[hop.tone];
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - t0.current) / 0.9);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    if (head.current) {
      head.current.position.copy(curve.getPoint(e));
      head.current.rotation.y += 0.25;
      head.current.visible = t < 1;
    }
    if (burst.current) {
      const k = Math.max(0, (clock.elapsedTime - t0.current - 0.9) / 0.6);
      burst.current.visible = k > 0 && k < 1;
      burst.current.scale.setScalar(0.6 + k * 1.8);
      (burst.current.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    }
  });
  return (
    <group>
      <Trail width={1.4} length={5} color={color} attenuation={(w) => w * w}>
        <group ref={head} position={curve.getPoint(0)}>
          {hop.tone === "pay" ? (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.2, 0.2, 0.05, 32]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} metalness={0.9} roughness={0.2} />
            </mesh>
          ) : (
            <mesh>
              <sphereGeometry args={[0.14, 24, 24]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          )}
        </group>
      </Trail>
      <mesh ref={burst} position={b} visible={false}>
        <ringGeometry args={[0.7, 0.8, 64]} />
        <meshBasicMaterial color={color} transparent side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <Html position={curve.getPoint(0.5).add(new THREE.Vector3(0, 0.45, 0))} center zIndexRange={[20, 10]}>
        <div className={`n3-hop n3-tone-${hop.tone}`}>{hop.label.length > 70 ? hop.label.slice(0, 69) + "…" : hop.label}</div>
      </Html>
    </group>
  );
}

function Rig() {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime * 0.15;
    camera.position.x = Math.sin(t) * 1.2;
    camera.position.y = 0.6 + Math.cos(t * 0.7) * 0.4;
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function FlowScene({ state, current, animKey }: { state: FlowState; current: Hop | null; animKey: number }) {
  const activeSpoke = current ? (current.from === "hub" ? current.to : current.from) : null;
  return (
    <div className="flow3d">
      <Canvas camera={{ position: [0, 0.6, 11], fov: 48 }} dpr={[1, 2]} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <color attach="background" args={["#070b18"]} />
        <fog attach="fog" args={["#070b18", 12, 26]} />
        <ambientLight intensity={0.35} />
        <pointLight position={[0, 4, 6]} intensity={40} color="#b9a6ff" />
        <pointLight position={[0, -4, 4]} intensity={20} color="#19fb9b" />
        <Stars radius={60} depth={30} count={2500} factor={3} saturation={0} fade speed={0.6} />
        {SPOKES.map((id) => (
          <Spoke key={id} to={id} active={activeSpoke === id} tone={activeSpoke === id ? current?.tone : undefined} />
        ))}
        <Hub node={state.nodes.hub} />
        {(["market", "liquidity", "safety", "composer"] as const).map((id) => (
          <AgentOrb key={id} id={id} node={state.nodes[id]} />
        ))}
        <DataSource node={state.nodes.coingecko} />
        <Vault node={state.nodes.solana} />
        {current && <Packet key={animKey} hop={current} />}
        <Rig />
        <EffectComposer>
          <Bloom luminanceThreshold={0.15} luminanceSmoothing={0.3} intensity={1.1} mipmapBlur />
          <Vignette eskil={false} offset={0.2} darkness={0.75} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
