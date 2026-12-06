"use client";
import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";

/** A number that rolls to its new value; it jumps when the reader prefers reduced motion. */
export function Counter({ value, digits }: { value: number; digits: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  // React renders the first value only; the effect owns the text after that, so renders never fight the tween.
  const first = useRef(value.toFixed(digits));
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) {
      el.textContent = value.toFixed(digits);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.6,
      ease: "easeOut",
      onUpdate: (v) => (el.textContent = v.toFixed(digits)),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, digits, reduced]);
  return <span ref={ref}>{first.current}</span>;
}
