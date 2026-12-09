"use client";
import { motion, useReducedMotion } from "motion/react";

/**
 * Home hero (#97): one sentence read the way the claim checker reads it. The cited figures come from the
 * recorded Jupiter brief (/recorded/jup-devnet); the struck figure shows what happens to a number with no evidence.
 */
type Part = string | { fig: string; cite: string } | { struck: string; why: string };
const SENTENCE: Part[] = [
  "Jupiter trades at ",
  { fig: "$0.2097", cite: "M2" },
  " with a market cap of ",
  { fig: "$696.1M", cite: "M3" },
  ", and its deepest pool holds ",
  { fig: "$1.42M", cite: "L1" },
  ". Fully diluted value is ",
  { struck: "$1.9B", why: "number has no cited evidence" },
  ".",
];

export function ProofHero() {
  const still = useReducedMotion();
  let beat = 0;
  const at = () => (still ? 0 : 0.35 + 0.32 * beat++);
  return (
    <figure className="proof" aria-label="How the checker reads a sentence">
      <p className="proof-sentence">
        {SENTENCE.map((p, i) => {
          if (typeof p === "string") return <span key={i}>{p}</span>;
          if ("fig" in p)
            return (
              <span key={i} className="proof-fig">
                {p.fig}
                <motion.span
                  className="cite proof-cite"
                  initial={still ? false : { opacity: 0, scale: 0.6, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: at(), type: "spring", stiffness: 420, damping: 22 }}
                >
                  {p.cite}
                </motion.span>
              </span>
            );
          const d = at();
          return (
            <span key={i} className="proof-struck">
              <span className="proof-struck-num">
                {p.struck}
                <motion.span
                  className="proof-strike"
                  aria-hidden="true"
                  initial={still ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: d, duration: 0.35, ease: [0.65, 0, 0.35, 1] }}
                />
              </span>
              <span className="sr-only"> (withheld: {p.why})</span>
            </span>
          );
        })}
      </p>
      <motion.p
        className="proof-verdict"
        initial={still ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: still ? 0 : 0.35 + 0.32 * 4 + 0.2, duration: 0.3 }}
        aria-hidden="true"
      >
        <span className="verdict-pass">3 figures matched to CoinGecko</span>
        <span className="verdict-held">1 withheld: no cited evidence</span>
      </motion.p>
      <figcaption>
        Cited figures from the <a href="/recorded/jup-devnet">recorded Jupiter brief</a>. The struck figure shows what the checker does with a number it cannot match.
      </figcaption>
    </figure>
  );
}
