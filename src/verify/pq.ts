/**
 * Post-quantum registers for the control-key trace (#111). Both are dated, cited and
 * deliberately small: they record what was published, not what we expect.
 *
 * 1. PQ_VERIFIERS: on-chain programs that verify a post-quantum signature and then act for a
 *    PDA. A control held through one of them is not exercisable by forging Ed25519 alone.
 *    The schemes are those the Solana Foundation and Blueshift list for Solana: Falcon-512,
 *    ML-DSA-44, Winternitz, XMSS and MAYO-2. Each run reads whether the program exists on
 *    mainnet, so the brief never assumes a deployment.
 * 2. TEAM_PLANS: what a token's issuer or team has said publicly about post-quantum security,
 *    from web research on the stated date. A token not listed gets "no published plan found
 *    as of" that date, never "no plan".
 *
 * Refresh both by hand, with sources, when a team publishes; they are data, not code paths.
 */
import { NETWORK_PLAN_URL } from "../postQuantumText.ts";
import { createHash } from "node:crypto";

export const PQ_REGISTER_DATE = "2026-12-10";

export interface PqVerifier {
  programId: string;
  scheme: "Falcon-512" | "ML-DSA-44" | "Winternitz" | "XMSS" | "MAYO-2";
  /** Who publishes it and what it is. */
  label: string;
  /** What the publisher said about deployment when we read it. */
  published: string;
  source: string;
}

/** Blueshift Vector (github.com/blueshift-gg/vector, README read 26 Oct 2026 copy, cited 10 Dec 2026). */
export const PQ_VERIFIERS: PqVerifier[] = [
  { programId: "HdkE3dPYgCRZJgLv64mbFmojyCprUim8VRXzK2wR6Qgm", scheme: "Falcon-512", label: "Blueshift Vector Falcon-512 verifier (used in Squads' Falcon-512 member test)", published: "no deployment status given; unaudited", source: "https://github.com/blueshift-gg/vector" },
  { programId: "5qR1iCC5hinGAR9iE8dp5xJyh3Wq1Cwsxa4BuBuJieMr", scheme: "ML-DSA-44", label: "Blueshift Vector ML-DSA-44 verifier", published: "local and undeployed per README", source: "https://github.com/blueshift-gg/vector" },
  { programId: "GvCGfvMTr8YZJZkV9KxaGF1Y2EzxUksur8iDwjVwJwGf", scheme: "Winternitz", label: "Blueshift Vector Winternitz verifier", published: "local and undeployed per README", source: "https://github.com/blueshift-gg/vector" },
  { programId: "7qCyy3NJQDMctSDiM4DxNjNR6TyasouyyRTBREhcXdsE", scheme: "XMSS", label: "Blueshift Vector XMSS verifier", published: "local and undeployed per README", source: "https://github.com/blueshift-gg/vector" },
];

/** Schemes Solana lists that have no program ID we could read yet. */
export const PQ_SCHEMES_WITHOUT_PROGRAM = ["MAYO-2 (Blueshift solana-mayo2: verifier library, no program ID read)", "Solana native recovery-key program (targeted Q1 2027; not deployed)"];

export const verifierFor = (programId: string | undefined) => PQ_VERIFIERS.find((v) => v.programId === programId);

export interface TeamPlan {
  team: string;
  status: "published" | "comment-only";
  /** One or two sentences, in our words, of what the source says. */
  summary: string;
  published: string;
  url: string;
}

/** By mint. Researched 10 Dec 2026 (Sydney) by web search; sources linked. */
export const TEAM_PLANS: Record<string, TeamPlan> = {
  // USDC
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
    team: "Circle (USDC issuer)", status: "published", published: "2026-12-04", url: "https://www.circle.com/blog/circles-preparations-for-the-post-quantum-era",
    summary: "Circle is frontloading most core post-quantum transition work into early 2027: hybrid classical and post-quantum signatures first, then a full switch. Each of USDC's 30+ networks needs its own path; the post does not name Solana or say how mint keys will move.",
  },
  // USDT
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: {
    team: "Tether (USDT issuer)", status: "comment-only", published: "2026-12-03", url: "https://thecryptobasic.com/2026/12/04/tether-ceo-says-no-need-to-panic-over-bitcoin-security-as-crypto-industry-works-toward-strict-quantum-upgrade-timelines/",
    summary: "Tether's CEO commented on Bitcoin only (\"No need to panic\") and announced no Tether or USDT post-quantum initiative or deadline.",
  },
};

/** The network-level plan every Solana token inherits. */
export const NETWORK_PLAN = {
  team: "Solana Foundation (network)", published: "2026-12-03", url: NETWORK_PLAN_URL,
  summary: "Opt-in post-quantum backup keys (Falcon-512, ML-DSA-44, SLH-DSA-128s) through a native program targeted for 31 Mar 2027; post-quantum consensus (Quantumglow) by end of 2027. Applies to wallets and custodians, not to a token's issuer by default.",
};

export const digestText = (s: string) => createHash("sha256").update(s).digest("hex");
