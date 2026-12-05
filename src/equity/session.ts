/**
 * NYSE session state for a moment in time (issue #28). Pure and clock-free: callers
 * pass the retrieval time, so a brief's session label is reproducible from its evidence.
 */

/** Pinned NYSE calendar. Source: nyse.com/markets/hours-calendars, read 5 Dec 2026. */
export const CALENDAR_VERSION = "nyse-2026-2027@2026-12-05";
const HOLIDAYS: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-01-19": "Martin Luther King Jr. Day",
  "2026-02-16": "Washington's Birthday",
  "2026-04-03": "Good Friday",
  "2026-05-25": "Memorial Day",
  "2026-06-19": "Juneteenth",
  "2026-07-03": "Independence Day (observed)",
  "2026-09-07": "Labor Day",
  "2026-11-26": "Thanksgiving Day",
  "2026-12-25": "Christmas Day",
  "2027-01-01": "New Year's Day",
  "2027-01-18": "Martin Luther King Jr. Day",
  "2027-02-15": "Washington's Birthday",
  "2027-03-26": "Good Friday",
};
/** Early close at 13:00 ET. */
const HALF_DAYS = new Set(["2026-11-27", "2026-12-24"]);

export type SessionState = "open" | "pre_market" | "after_hours" | "closed_overnight" | "closed_weekend" | "closed_holiday";

export interface Session {
  state: SessionState;
  label: string;
  /** New York local date and time used for the decision. */
  newYork: string;
  holiday?: string;
  /** The most recent regular-session close at or before the time (ISO 8601, UTC). */
  lastClose: string;
  calendar: string;
}

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

function nyParts(t: Date) {
  const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday as string };
}

const isWeekend = (wd: string) => wd === "Sat" || wd === "Sun";
const OPEN = 9 * 60 + 30;
const closeMinutes = (date: string) => (HALF_DAYS.has(date) ? 13 * 60 : 16 * 60);
const isTradingDay = (date: string, wd: string) => !isWeekend(wd) && !HOLIDAYS[date];

/** UTC instant for a New York wall-clock date and minute, handling daylight saving. */
function nyInstant(date: string, minutes: number): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
  for (const offsetH of [4, 5]) {
    const t = new Date(guess + offsetH * 3600_000);
    const p = nyParts(t);
    if (p.date === date && p.minutes === minutes) return t;
  }
  return new Date(guess + 5 * 3600_000);
}

function lastCloseAtOrBefore(t: Date): Date {
  let probe = new Date(t);
  for (let i = 0; i < 10; i++) {
    const p = nyParts(probe);
    if (isTradingDay(p.date, p.weekday)) {
      const close = nyInstant(p.date, closeMinutes(p.date));
      if (close.getTime() <= t.getTime()) return close;
    }
    probe = new Date(nyInstant(p.date, 12 * 60).getTime() - 24 * 3600_000);
  }
  throw new Error("no trading day in the last 10 days; calendar needs updating");
}

export function nyseSession(t: Date): Session {
  const p = nyParts(t);
  const lastClose = lastCloseAtOrBefore(t).toISOString();
  const base = { newYork: `${p.date} ${String(Math.floor(p.minutes / 60)).padStart(2, "0")}:${String(p.minutes % 60).padStart(2, "0")} ET`, lastClose, calendar: CALENDAR_VERSION };
  if (isWeekend(p.weekday)) return { ...base, state: "closed_weekend", label: "closed (weekend)" };
  const holiday = HOLIDAYS[p.date];
  if (holiday) return { ...base, state: "closed_holiday", label: `closed (${holiday})`, holiday };
  const close = closeMinutes(p.date);
  if (p.minutes >= OPEN && p.minutes < close) return { ...base, state: "open", label: HALF_DAYS.has(p.date) ? "open (early close 13:00 ET)" : "open" };
  if (p.minutes >= 4 * 60 && p.minutes < OPEN) return { ...base, state: "pre_market", label: "pre-market" };
  if (p.minutes >= close && p.minutes < 20 * 60) return { ...base, state: "after_hours", label: "after-hours" };
  return { ...base, state: "closed_overnight", label: "closed (overnight)" };
}
