import "server-only";
import pg from "pg";
import type { Stamped } from "../../src/events.ts";
import type { Brief } from "../../src/brief.ts";
import type { GlanceSpec } from "../../src/a2ui/glance.ts";
import { CURRENT_REPORT_VERSION, reportVersionOf } from "../../src/reportVersion.ts";
import type { DeeperState } from "../../src/deeper.ts";

type DeeperStatus = DeeperState["status"];

export interface RunRow {
  id: string;
  createdAt: string;
  mode: "live" | "fixture";
  settlement: string;
  query: string;
  mint: string | null;
  status: "running" | "done" | "failed";
  briefMarkdown: string | null;
  /** The machine-readable brief (src/agent.ts BriefJson) for runs finished after issue #60. */
  briefJson: unknown | null;
  /** The structured brief behind the reading view (#58, #42); older runs have none. */
  brief: Brief | null;
  /** The brief's visuals as composed when the run finished (A2UI step, #89); older runs have none. */
  glance?: GlanceSpec | null;
  chargedUsdc: string;
  /** The brief's report version (#117): stored since then, derived from what older runs hold; null for stock comparisons. */
  reportVersion: number | null;
  /** The older run this one refreshed (#117), once the run has finished. */
  refreshOf?: string | null;
  /** The run's Go deeper Budget and paid follow-ups (#144), stored beside the brief, not in it. */
  deeper?: DeeperState | null;
}

/** What finish() stores besides the brief: the older run a refresh replaces (#117). */
export interface FinishExtra {
  refreshOf?: string;
}

type NewRun = Omit<RunRow, "createdAt" | "briefMarkdown" | "briefJson" | "brief" | "chargedUsdc" | "status" | "reportVersion" | "refreshOf">;

export interface RunStore {
  create(run: NewRun): Promise<void>;
  append(id: string, e: Stamped): Promise<void>;
  finish(id: string, status: "done" | "failed", briefMarkdown: string | null, chargedUsdc: string, briefJson?: unknown, brief?: Brief | null, glance?: GlanceSpec | null, extra?: FinishExtra): Promise<void>;
  /** Store visuals composed after the run finished (#89); a run without a stored brief is left alone. */
  setGlance(id: string, glance: GlanceSpec): Promise<void>;
  get(id: string): Promise<RunRow | undefined>;
  events(id: string, afterSeq: number): Promise<Stamped[]>;
  recent(limit: number): Promise<RunRow[]>;
  /** Live runs since a time: "paid" runs settle on Solana; "free" ones (stock comparisons) settle nothing. */
  liveRunsSince(since: Date, kind?: "paid" | "free"): Promise<number>;
  running(): Promise<RunRow | undefined>;
  /** The newest finished run on a mint that stored its structured brief (A2UI card, #77), optionally of one mode (#117). */
  latestBrief(mint: string, mode?: RunRow["mode"]): Promise<RunRow | undefined>;
  /** Mark live runs still "running" past STALE_MINUTES as failed (the host killed them); returns their ids. */
  expireStale(): Promise<string[]>;
  /** Store a finished run's Go deeper state (#144) beside its brief; a run without a brief is left alone. */
  setDeeper(id: string, state: DeeperState): Promise<void>;
  /**
   * Mark a paid follow-up in flight until `until`, only if the Budget is open and no other one is:
   * the single gate against two follow-ups paying at once. Returns whether this caller got it.
   */
  /** Mark a Budget busy until a time, if its status is one of `statuses` (default open) and it is not busy. */
  claimDeeper(id: string, until: string, statuses?: DeeperStatus[]): Promise<boolean>;
  /** Runs whose Go deeper Budget is still open or failed to close, for the idle close and its retry. */
  openDeepers(): Promise<RunRow[]>;
  /** Go deeper Budgets opened on saved reports since a time: they count against the daily cap. */
  deeperOpenedSince(since: Date): Promise<number>;
}

/**
 * A run function may live 800 s on Vercel (maxDuration in app/api/runs, brief, mcp). The
 * in-progress lock covers that whole window, and a run still "running" after it was
 * killed by the host, so it is closed as failed instead of showing as running forever.
 */
export const LOCK_MINUTES = 14;
export const STALE_MINUTES = 15;
/** The run function's maxDuration (app/api/runs): work after the brief, such as the visuals step, must end inside it. */
export const RUN_LIFETIME_MS = 800_000;
export const STALE_ERROR = "The run passed the hosting time limit before it finished. Its brief was not written; start a new run.";

class MemoryStore implements RunStore {
  private runs = new Map<string, RunRow>();
  private log = new Map<string, Stamped[]>();
  async create(r: NewRun) {
    this.runs.set(r.id, { ...r, createdAt: new Date().toISOString(), status: "running", briefMarkdown: null, briefJson: null, brief: null, chargedUsdc: "0", reportVersion: null });
    this.log.set(r.id, []);
  }
  async append(id: string, e: Stamped) {
    this.log.get(id)?.push(e);
  }
  async finish(id: string, status: "done" | "failed", briefMarkdown: string | null, chargedUsdc: string, briefJson?: unknown, brief: Brief | null = null, glance: GlanceSpec | null = null, extra: FinishExtra = {}) {
    const r = this.runs.get(id);
    if (!r) return;
    const storedVersion = brief ? CURRENT_REPORT_VERSION : null;
    Object.assign(r, { status, briefMarkdown, briefJson: briefJson ?? null, brief, glance, chargedUsdc, refreshOf: extra.refreshOf ?? null });
    r.reportVersion = briefMarkdown === null ? null : reportVersionOf({ mint: r.mint, briefMarkdown, brief, storedVersion });
  }
  async setGlance(id: string, glance: GlanceSpec) {
    const r = this.runs.get(id);
    if (r && r.briefMarkdown !== null) r.glance = glance;
  }
  async get(id: string) {
    return this.runs.get(id);
  }
  async events(id: string, afterSeq: number) {
    return (this.log.get(id) ?? []).filter((e) => e.seq > afterSeq);
  }
  async recent(limit: number) {
    return [...this.runs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }
  async liveRunsSince(since: Date, kind: "paid" | "free" = "paid") {
    return [...this.runs.values()].filter((r) => r.mode === "live" && (r.settlement === "none") === (kind === "free") && new Date(r.createdAt) >= since).length;
  }
  async running() {
    return [...this.runs.values()].find((r) => r.mode === "live" && r.settlement !== "none" && r.status === "running" && Date.now() - new Date(r.createdAt).getTime() < LOCK_MINUTES * 60_000);
  }
  async latestBrief(mint: string, mode?: RunRow["mode"]) {
    return [...this.runs.values()].filter((r) => r.mint === mint && r.status === "done" && r.brief && (!mode || r.mode === mode)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  }
  async expireStale() {
    const stale = [...this.runs.values()].filter((r) => r.mode === "live" && r.status === "running" && Date.now() - new Date(r.createdAt).getTime() >= STALE_MINUTES * 60_000);
    for (const r of stale) {
      const log = this.log.get(r.id) ?? [];
      const seq = log.reduce((m, e) => Math.max(m, e.seq), 0) + 1;
      log.push({ type: "run.finished", ok: false, error: STALE_ERROR, totalChargedUsdc: "0.000000", seq, at: new Date().toISOString() });
      r.status = "failed";
    }
    return stale.map((r) => r.id);
  }
  async setDeeper(id: string, state: DeeperState) {
    const r = this.runs.get(id);
    if (r && r.briefMarkdown !== null) r.deeper = state;
  }
  async claimDeeper(id: string, until: string, statuses: DeeperStatus[] = ["open"]) {
    const d = this.runs.get(id)?.deeper;
    if (!d || !statuses.includes(d.status) || (d.busyUntil && new Date(d.busyUntil).getTime() > Date.now())) return false;
    d.busyUntil = until;
    return true;
  }
  async openDeepers() {
    return [...this.runs.values()].filter((r) => r.deeper?.status === "open" || r.deeper?.status === "close-failed");
  }
  async deeperOpenedSince(since: Date) {
    return [...this.runs.values()].flatMap((r) => (r.deeper ? [r.deeper, ...(r.deeper.earlier ?? [])] : [])).filter((d) => d.opener === "saved" && new Date(d.openedAt) >= since).length;
  }
}

class PgStore implements RunStore {
  constructor(private readonly pool: pg.Pool) {}
  private row(r: Record<string, unknown>): RunRow {
    const stored = r.brief as { markdown?: string; brief?: Brief; reportVersion?: number; refreshOf?: string } | null;
    const mint = (r.mint as string | null) ?? null;
    const briefMarkdown = stored?.markdown ?? null;
    return {
      id: String(r.id),
      createdAt: new Date(r.created_at as string).toISOString(),
      mode: r.mode as RunRow["mode"],
      settlement: String(r.settlement),
      query: String(r.query),
      mint,
      status: r.status as RunRow["status"],
      briefMarkdown,
      briefJson: ((r.brief as { json?: unknown } | null)?.json) ?? null,
      brief: ((r.brief as { brief?: Brief } | null)?.brief) ?? null,
      glance: ((r.brief as { glance?: GlanceSpec } | null)?.glance) ?? null,
      chargedUsdc: String(r.charged_usdc),
      reportVersion: briefMarkdown === null ? null : reportVersionOf({ mint, briefMarkdown, brief: stored?.brief ?? null, storedVersion: stored?.reportVersion ?? null }),
      refreshOf: stored?.refreshOf ?? null,
      deeper: ((r.brief as { deeper?: DeeperState } | null)?.deeper) ?? null,
    };
  }
  async create(r: NewRun) {
    await this.pool.query("insert into redd_web.runs (id, mode, settlement, query, mint, status) values ($1, $2, $3, $4, $5, 'running')", [r.id, r.mode, r.settlement, r.query, r.mint]);
  }
  async append(id: string, e: Stamped) {
    await this.pool.query("insert into redd_web.events (run_id, seq, at, event) values ($1, $2, $3, $4)", [id, e.seq, e.at, JSON.stringify(e)]);
  }
  async finish(id: string, status: "done" | "failed", briefMarkdown: string | null, chargedUsdc: string, briefJson?: unknown, brief: Brief | null = null, glance: GlanceSpec | null = null, extra: FinishExtra = {}) {
    // The brief column is jsonb: the markdown, plus the machine-readable brief since issue #60 and the
    // structured brief behind the reading view since #58 (no migration needed).
    const stored = briefMarkdown === null ? null : JSON.stringify({
      markdown: briefMarkdown,
      ...(briefJson === undefined ? {} : { json: briefJson }),
      ...(brief ? { brief } : {}),
      ...(glance ? { glance } : {}),
      // The report version (#117) is that of the structured brief; a stock comparison has none.
      ...(brief ? { reportVersion: CURRENT_REPORT_VERSION } : {}),
      ...(extra.refreshOf ? { refreshOf: extra.refreshOf } : {}),
    });
    await this.pool.query("update redd_web.runs set status = $2, brief = $3, charged_usdc = $4 where id = $1", [id, status, stored, chargedUsdc]);
  }
  async setDeeper(id: string, state: DeeperState) {
    await this.pool.query("update redd_web.runs set brief = brief || jsonb_build_object('deeper', $2::jsonb) where id = $1 and brief is not null", [id, JSON.stringify(state)]);
  }
  async claimDeeper(id: string, until: string, statuses: DeeperStatus[] = ["open"]) {
    // One statement: of two requests at once, only the update that flips busyUntil gets the call.
    const { rowCount } = await this.pool.query(
      `update redd_web.runs set brief = jsonb_set(brief, '{deeper,busyUntil}', to_jsonb($2::text))
       where id = $1 and brief->'deeper'->>'status' = any($3::text[])
         and coalesce((brief->'deeper'->>'busyUntil')::timestamptz, 'epoch'::timestamptz) <= now()`,
      [id, until, statuses],
    );
    return (rowCount ?? 0) === 1;
  }
  async openDeepers() {
    const { rows } = await this.pool.query("select * from redd_web.runs where brief->'deeper'->>'status' in ('open', 'close-failed') order by created_at desc limit 50");
    return rows.map((r) => this.row(r));
  }
  async deeperOpenedSince(since: Date) {
    const { rows } = await this.pool.query(
      `select count(*)::int as n from redd_web.runs r,
         lateral (select r.brief->'deeper' as d union all select jsonb_array_elements(coalesce(r.brief->'deeper'->'earlier', '[]'::jsonb))) x
       where r.brief ? 'deeper' and x.d->>'opener' = 'saved' and (x.d->>'openedAt')::timestamptz >= $1`,
      [since],
    );
    return Number(rows[0]?.n ?? 0);
  }
  async setGlance(id: string, glance: GlanceSpec) {
    await this.pool.query("update redd_web.runs set brief = brief || jsonb_build_object('glance', $2::jsonb) where id = $1 and brief is not null", [id, JSON.stringify(glance)]);
  }
  async get(id: string) {
    const { rows } = await this.pool.query("select * from redd_web.runs where id = $1", [id]);
    return rows[0] ? this.row(rows[0]) : undefined;
  }
  async events(id: string, afterSeq: number) {
    const { rows } = await this.pool.query("select event from redd_web.events where run_id = $1 and seq > $2 order by seq", [id, afterSeq]);
    return rows.map((r) => r.event as Stamped);
  }
  async recent(limit: number) {
    const { rows } = await this.pool.query("select * from redd_web.runs order by created_at desc limit $1", [limit]);
    return rows.map((r) => this.row(r));
  }
  async liveRunsSince(since: Date, kind: "paid" | "free" = "paid") {
    const settled = kind === "free" ? "settlement = 'none'" : "settlement <> 'none'";
    const { rows } = await this.pool.query(`select count(*)::int as n from redd_web.runs where mode = 'live' and ${settled} and created_at >= $1`, [since]);
    return Number(rows[0]?.n ?? 0);
  }
  async running() {
    const { rows } = await this.pool.query("select * from redd_web.runs where mode = 'live' and settlement <> 'none' and status = 'running' and created_at > now() - make_interval(mins => $1) order by created_at desc limit 1", [LOCK_MINUTES]);
    return rows[0] ? this.row(rows[0]) : undefined;
  }
  async latestBrief(mint: string, mode?: RunRow["mode"]) {
    const { rows } = await this.pool.query(
      "select * from redd_web.runs where mint = $1 and status = 'done' and brief->'brief' is not null and ($2::text is null or mode = $2) order by created_at desc limit 1",
      [mint, mode ?? null],
    );
    return rows[0] ? this.row(rows[0]) : undefined;
  }
  async expireStale() {
    // One statement, so two pollers never both close the same run: only the update that flips the row appends.
    const { rows } = await this.pool.query(
      "update redd_web.runs set status = 'failed' where mode = 'live' and status = 'running' and created_at <= now() - make_interval(mins => $1) returning id",
      [STALE_MINUTES],
    );
    for (const r of rows) {
      const id = String(r.id);
      const { rows: last } = await this.pool.query("select coalesce(max(seq), 0)::int as seq from redd_web.events where run_id = $1", [id]);
      const e: Stamped = { type: "run.finished", ok: false, error: STALE_ERROR, totalChargedUsdc: "0.000000", seq: Number(last[0]?.seq ?? 0) + 1, at: new Date().toISOString() };
      await this.append(id, e);
    }
    return rows.map((r) => String(r.id));
  }
}

const g = globalThis as unknown as { __reddStore?: RunStore };

/** Postgres when REDD_DATABASE_URL is set (Supabase pooler, provider_kit_app login); otherwise in memory for local use. */
export function store(): RunStore {
  if (!g.__reddStore) {
    const url = process.env.REDD_DATABASE_URL;
    g.__reddStore = url ? new PgStore(new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 })) : new MemoryStore();
  }
  return g.__reddStore;
}
