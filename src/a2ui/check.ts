/**
 * The claim checker's rule applied to concierge prose (#82): a number may appear only when
 * it equals, after the rounding written, an observation cited in the same sentence.
 * Same functions the brief's summary uses (src/claims.ts), so the concierge cannot say what
 * the brief could not.
 */
import { citedIds, closeEnough, parseWritten, figuresIn, sentences } from "../claims.ts";
import type { BriefView } from "../view.ts";

/** Values each citable ID stands for: observations, plus C1-C3 for the brief's own cost. */
export function citableValues(view: BriefView): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, o] of Object.entries(view.observations)) {
    const n = Number(o.exact.split(" ")[0]);
    if (o.exact && Number.isFinite(n)) out.set(id, n);
  }
  out.set("C1", Number(view.cost.totalUsdc));
  out.set("C2", Number(view.cost.specialistsUsdc));
  out.set("C3", Number(view.cost.dataUsdc));
  return out;
}

/** Reasons the prose breaks the rule; empty when it passes. */
export function checkProse(text: string, view: BriefView): string[] {
  const values = citableValues(view);
  const known = new Set([...Object.keys(view.observations), "C1", "C2", "C3"]);
  const reasons: string[] = [];
  for (const id of citedIds(text)) if (!known.has(id)) reasons.push(`cites ${id}, which this brief does not have`);
  for (const s of sentences(text)) {
    const cited = citedIds(s).filter((id) => values.has(id));
    for (const figure of figuresIn(s)) {
      const m = figure.written;
      const n = parseWritten(m);
      const ok = cited.some((id) => {
        const obs = view.observations[id];
        if (!figure.accepts(obs?.unit ?? "USDC", obs?.metric)) return false;
        const v = values.get(id)!;
        return closeEnough(n, v, m) || (n >= 0 && closeEnough(n, Math.abs(v), m));
      });
      if (!ok) reasons.push(`number ${m} matches no observation cited in its sentence`);
    }
  }
  return [...new Set(reasons)];
}
