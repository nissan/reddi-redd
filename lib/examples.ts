import { isLatest } from "../src/reportVersion.ts";

/**
 * The examples gallery on the home page (issue #59): finished briefs a judge can
 * open in one tap before starting a run of their own. Pure, so it is tested
 * without a database; the server feeds it stored runs.
 */

export interface StoredRun {
  id: string;
  createdAt: string;
  mode: "live" | "fixture";
  status: "running" | "done" | "failed";
  query: string;
  mint: string | null;
  briefMarkdown: string | null;
  chargedUsdc: string;
  /** Report version (#117); absent or null where unknown. */
  reportVersion?: number | null;
}

export interface Example {
  id: string;
  title: string;
  /** The checked summary's opening, or the first passed finding when there is no summary. */
  teaser: string;
  mode: "live" | "fixture";
  chargedUsdc: string;
  createdAt: string;
  pinned: boolean;
  reportVersion: number | null;
}

/** A brief is complete when every section has an answer and no specialist or composer failed outright. */
export function complete(markdown: string): boolean {
  // "_Withheld: …_" with no sentence is a specialist that gave nothing usable; "_Withheld by the claim checker_" is a catch, still complete.
  if (/^- _Withheld: /m.test(markdown)) return false;
  // A summary the checker caught still leaves a complete, honest brief (the run view shows it in amber);
  // a composer that gave nothing usable does not.
  const summary = /^- _Summary withheld: (.*)_\.?$/m.exec(markdown);
  if (summary && /unavailable|not valid summary JSON|call failed/.test(summary[1]!)) return false;
  return /^## (Market|Liquidity|Safety)$/m.test(markdown);
}

export function teaser(markdown: string, max = 200): string {
  const lines = markdown.split("\n");
  const s = lines.indexOf("## Summary");
  let text = s >= 0 ? lines.slice(s + 1).find((l) => l.trim() && !l.startsWith("#")) ?? "" : "";
  if (!text || text.startsWith("- _")) text = lines.find((l) => /^- (?!_|Mint:|Pools:|Quote:|Planner:|Budget |market:|liquidity:|safety:|composer:)/.test(l))?.slice(2) ?? "";
  text = text.replace(/\s*\[[A-Z]+\d+(?:,\s*[A-Z]+\d+)*\]/g, "").replace(/\*\*/g, "").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function title(markdown: string, fallback: string): string {
  const m = /^# Due-diligence brief: (.+)$/m.exec(markdown);
  return m ? m[1]! : fallback;
}

/**
 * Pinned run ids first (in the order given), then the newest complete paid run
 * per token, then synthetic ones, up to `limit`. Incomplete or unfinished runs never show.
 * Latest-version briefs (#117) come first in each group, and a pinned brief that is
 * older than the latest version gives way to the newest latest-version brief of its token.
 */
export function pickExamples(runs: StoredRun[], pinned: string[], limit = 4): Example[] {
  const usable = runs.filter((r) => r.status === "done" && r.briefMarkdown && complete(r.briefMarkdown));
  const latest = (r: StoredRun) => isLatest(r.reportVersion ?? null);
  const byId = new Map(usable.map((r) => [r.id, r]));
  const out: StoredRun[] = [];
  const seen = new Set<string>();
  const add = (r: StoredRun | undefined) => {
    if (!r || out.length >= limit) return;
    const key = (r.mint ?? r.query).toLowerCase();
    if (out.some((x) => x.id === r.id) || seen.has(key)) return;
    seen.add(key);
    out.push(r);
  };
  const newest = [...usable].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const id of pinned) {
    const r = byId.get(id);
    add(r && !latest(r) ? newest.find((x) => latest(x) && x.mode === r.mode && (x.mint ?? x.query) === (r.mint ?? r.query)) ?? r : r);
  }
  // Fully clean briefs first, then ones where the checker caught the summary.
  const clean = (r: StoredRun) => !/^- _Summary withheld: /m.test(r.briefMarkdown!);
  for (const r of newest) if (r.mode === "live" && clean(r) && latest(r)) add(r);
  for (const r of newest) if (r.mode === "live" && clean(r)) add(r);
  for (const r of newest) if (r.mode === "live") add(r);
  for (const r of newest) if (r.mode === "fixture") add(r);
  const pin = new Set(pinned);
  return out.map((r) => ({
    id: r.id,
    title: title(r.briefMarkdown!, r.query),
    teaser: teaser(r.briefMarkdown!),
    mode: r.mode,
    chargedUsdc: r.chargedUsdc,
    createdAt: r.createdAt,
    pinned: pin.has(r.id),
    reportVersion: r.reportVersion ?? null,
  }));
}

/** REDD_EXAMPLE_RUNS: comma-separated run ids to pin, in order. */
export function pinnedIds(raw: string | undefined): string[] {
  return (raw ?? "").split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f-]{36}$/i.test(s));
}
