/**
 * Report versions (issue #117, REDD-049). Each change that alters what a stored
 * brief holds raises CURRENT_REPORT_VERSION by one and adds a line below, so the
 * home page can say which version a stored brief is and an older one can offer a
 * refresh. Pure, so it is tested without a database.
 */

export interface ReportVersion {
  version: number;
  /** What this version added, as a reader would say it. */
  adds: string;
  issue: number;
}

export const REPORT_VERSIONS: readonly ReportVersion[] = [
  { version: 1, adds: "a Markdown brief with checked findings and receipts", issue: 9 },
  { version: 2, adds: "the readable brief with a sentence audit and figure visuals", issue: 58 },
  { version: 3, adds: "a cross-check of CoinGecko figures against independent sources", issue: 99 },
  { version: 4, adds: "control keys and post-quantum exposure under Safety", issue: 111 },
  { version: 5, adds: "more CoinGecko evidence per specialist, checked against our own figures", issue: 113 },
  { version: 6, adds: "post-quantum exposure as its own headed section of every Safety report", issue: 142 },
];

export const CURRENT_REPORT_VERSION = REPORT_VERSIONS.at(-1)!.version;

/** How long a current paid brief answers a refresh for the same token instead of a new paid run. */
export const REFRESH_REUSE_MS = 24 * 3600_000;

/** The parts of a stored run that tell its version. */
export interface VersionedRun {
  mint: string | null;
  briefMarkdown: string | null;
  /** The structured brief (#58); only its sections are read. */
  brief: { sections?: Array<{ role?: string; crossCheck?: unknown; keyExposure?: unknown }> } | null;
  /** The version written when the run finished; runs before #117 have none. */
  storedVersion?: number | null;
}

/** A tokenized-stock comparison (#57) is a different report: it has no brief version. */
export function isStockRun(mint: string | null): boolean {
  return Boolean(mint?.startsWith("rwa:"));
}

/**
 * The report version of a stored run: as written when it finished, else derived from
 * what it holds. Null for a stock comparison or a run with no brief.
 */
export function reportVersionOf(r: VersionedRun): number | null {
  if (isStockRun(r.mint)) return null;
  if (Number.isInteger(r.storedVersion) && r.storedVersion! >= 1) return r.storedVersion!;
  if (!r.brief) return r.briefMarkdown ? 1 : null;
  const sections = r.brief.sections ?? [];
  if (sections.some((s) => s.role === "post-quantum")) return 6;
  if (sections.some((s) => s.keyExposure !== undefined)) return 4;
  if (sections.some((s) => s.crossCheck !== undefined)) return 3;
  return 2;
}

export function isLatest(version: number | null): boolean {
  return version !== null && version >= CURRENT_REPORT_VERSION;
}

/** What versions after `version` add, oldest first. */
export function addedSince(version: number): ReportVersion[] {
  return REPORT_VERSIONS.filter((v) => v.version > version);
}

/** "v4, latest" or "v2, older version". */
export function versionLabel(version: number | null): string | null {
  if (version === null) return null;
  return `v${version}, ${isLatest(version) ? "latest" : "older version"}`;
}

export interface RefreshCandidate {
  id: string;
  createdAt: string;
  mode: "live" | "fixture";
  status: string;
  version: number | null;
}

/**
 * What a refresh of `old` should do (#117): reuse a brief that is already current, or start
 * a new run. A paid run is reused when a current brief for the token finished within
 * REFRESH_REUSE_MS, so repeated presses start at most one paid run per token per day.
 * A synthetic one is reused only when the old run is itself current.
 */
export function refreshPlan(old: RefreshCandidate, latest: RefreshCandidate | undefined, now = Date.now()): { reuse: string } | { start: true } {
  if (old.status === "done" && isLatest(old.version)) return { reuse: old.id };
  if (latest && latest.id !== old.id && latest.status === "done" && isLatest(latest.version) && latest.mode === old.mode) {
    if (old.mode === "fixture" || now - Date.parse(latest.createdAt) < REFRESH_REUSE_MS) return { reuse: latest.id };
  }
  return { start: true };
}
