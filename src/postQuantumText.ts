/** The post-quantum section's names and framing (#142), kept free of server code so client components can import them. */
export const POST_QUANTUM_ROLE = "post-quantum";
export const POST_QUANTUM_TITLE = "Post-quantum exposure";
/** The framing every rendering of the section carries (#111): an indicator, never a prediction. */
export const POST_QUANTUM_FRAMING =
  "An exposure indicator: what a broken Ed25519 signature scheme would reach for this token, its issuer's plan and the network's. Not a prediction, and nothing here is called quantum-safe.";

/** Dated network milestones from the Solana Foundation's plan (register dated 10 Dec 2026; see src/verify/pq.ts NETWORK_PLAN). */
export const NETWORK_PLAN_URL = "https://solana.com/news/solana-is-going-post-quantum";
export const NETWORK_MILESTONES: ReadonlyArray<{ date: string; label: string }> = [
  { date: "2026-12-03", label: "Solana Foundation publishes its post-quantum plan" },
  { date: "2027-03-31", label: "Opt-in post-quantum backup keys (target)" },
  { date: "2027-12-31", label: "Post-quantum consensus, Quantumglow (by end of 2027)" },
];
