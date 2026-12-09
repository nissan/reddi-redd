"use client";
import { LOGO, ROLE, type Hop, type NodeId, type FlowState } from "../lib/client/flow.ts";

const POS: Record<NodeId, { x: number; y: number; title: string; sub: string }> = {
  hub: { x: 450, y: 270, title: "Researcher", sub: "runs the CoinGecko workflow" },
  market: { x: 170, y: 120, title: "Market", sub: "specialist agent" },
  liquidity: { x: 170, y: 420, title: "Liquidity", sub: "specialist agent" },
  safety: { x: 730, y: 120, title: "Safety", sub: "specialist agent" },
  composer: { x: 730, y: 420, title: "Composer", sub: "writes the summary" },
  coingecko: { x: 450, y: 70, title: "CoinGecko API", sub: "evidence source" },
  solana: { x: 450, y: 470, title: "Solana", sub: "Budget escrow" },
  browser: { x: 810, y: 270, title: "Your browser", sub: "waits for the brief" },
};

/** Portrait layout for phones: two columns of specialists around the Researcher, sources above and below. */
const POS_COMPACT: Record<NodeId, { x: number; y: number }> = {
  coingecko: { x: 200, y: 52 },
  market: { x: 98, y: 172 },
  safety: { x: 302, y: 172 },
  hub: { x: 200, y: 302 },
  liquidity: { x: 98, y: 432 },
  composer: { x: 302, y: 432 },
  solana: { x: 98, y: 552 },
  browser: { x: 302, y: 552 },
};

/**
 * On phones Solana and the browser share the bottom row, so their links run down the gap
 * between the specialist columns and fork there instead of cutting through a specialist.
 */
const ROUTE_COMPACT: Partial<Record<NodeId, Array<[number, number]>>> = {
  solana: [[200, 492], [98, 492]],
  browser: [[200, 492], [302, 492]],
};

const EDGES: Array<[NodeId, NodeId]> = [
  ["hub", "market"],
  ["hub", "liquidity"],
  ["hub", "safety"],
  ["hub", "composer"],
  ["hub", "coingecko"],
  ["hub", "solana"],
  ["hub", "browser"],
];

const W = 150;
const H = 74;

export function FlowView({ state, current, animKey, compact = false }: { state: FlowState; current: Hop | null; animKey: number; compact?: boolean }) {
  const at = (id: NodeId) => (compact ? { ...POS[id], ...POS_COMPACT[id] } : POS[id]);
  /** Points from the Researcher to `id`, through any phone-layout waypoints. */
  const route = (id: NodeId) => [[at("hub").x, at("hub").y], ...((compact && ROUTE_COMPACT[id]) || []), [at(id).x, at(id).y]];
  const pathOf = (from: NodeId, to: NodeId) => {
    const pts = from === "hub" ? route(to) : to === "hub" ? route(from).reverse() : [[at(from).x, at(from).y], [at(to).x, at(to).y]];
    return pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  };
  const active = current ? new Set([`${current.from}-${current.to}`, `${current.to}-${current.from}`]) : new Set<string>();
  return (
    <svg className={`flow ${compact ? "flow-compact" : ""}`} viewBox={compact ? "0 0 400 632" : "0 0 900 540"} role="img" aria-label="Agent flow">
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {EDGES.map(([a, b]) => (
        <path
          key={`${a}-${b}`}
          d={pathOf(a, b)}
          style={{ fill: "none" }}
          className={`edge ${active.has(`${a}-${b}`) ? `edge-active tone-${current!.tone}` : ""}`}
        />
      ))}
      {(Object.keys(POS) as NodeId[]).map((id) => {
        const p = at(id);
        const n = state.nodes[id];
        return (
          <g key={id} className={`node node-${n.status} ${id === "coingecko" || id === "solana" ? "node-ext" : ""} ${id === "browser" ? "node-browser" : ""} ${ROLE[id] ? `node-${ROLE[id]!.kind}` : ""}`} transform={`translate(${p.x - W / 2} ${p.y - H / 2})`}>
            {ROLE[id] && <text x={W / 2} y="-7" className={`node-tag tag-${ROLE[id]!.kind}`}>{ROLE[id]!.tag}</text>}
            <rect width={W} height={H} rx="12" />
            {LOGO[id] && <image href={LOGO[id]} x={W / 2 + 11 - p.title.length * 3.8 - 22} y="9" width="18" height="18" />}
            <text x={LOGO[id] ? W / 2 + 11 : W / 2} y="22" className="node-title">{p.title}</text>
            <text x={W / 2} y="38" className="node-sub">{n.lines[0] ?? p.sub}</text>
            {n.lines.slice(1, 3).map((l, i) => (
              <text key={i} x={W / 2} y={52 + i * 13} className="node-line">{l}</text>
            ))}
          </g>
        );
      })}
      {current && (
        <g key={animKey}>
          <circle r="9" className={`packet tone-${current.tone}`} filter="url(#glow)">
            <animateMotion dur="0.7s" fill="freeze" path={pathOf(current.from, current.to)} />
          </circle>
          <text x={compact ? 200 : (at(current.from).x + at(current.to).x) / 2} y={compact ? 620 : (at(current.from).y + at(current.to).y) / 2 - 14} className={`hop-label tone-${current.tone}`}>
            {current.label.length > (compact ? 52 : 70) ? current.label.slice(0, compact ? 51 : 69) + "…" : current.label}
          </text>
        </g>
      )}
    </svg>
  );
}
