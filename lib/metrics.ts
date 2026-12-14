// Pure calculations for scripts/sprint-metrics.mts.

export interface Stats {
  n: number;
  mean: number;
  median: number;
  p95: number;
  min: number;
  max: number;
}

export function stats(values: (number | null | undefined)[]): Stats | null {
  const v = values
    .filter((x): x is number => Number.isFinite(x))
    .sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.length >> 1;
  return {
    n: v.length,
    mean: v.reduce((s, x) => s + x, 0) / v.length,
    median: v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2,
    p95: v[Math.ceil(0.95 * v.length) - 1], // nearest rank
    min: v[0],
    max: v[v.length - 1],
  };
}

const round = (x: number) => Math.round(x * 10) / 10;

export function formatStats(s: Stats | null, unit: string): string {
  if (!s) return "no data";
  const f = (x: number) => `${round(x)}${unit}`;
  return `mean ${f(s.mean)}, median ${f(s.median)}, p95 ${f(s.p95)}, range ${round(s.min)}–${f(s.max)} (n=${s.n})`;
}

export function percent(part: number, whole: number): string {
  return whole ? `${((100 * part) / whole).toFixed(1)}%` : "n/a";
}

// The PR's coverage % from an Octocov comment. With a main report to compare,
// the row is "| **Coverage** | main | [PR](link) | +/- |"; without one, the
// value is the first cell of the row under the "| Coverage |" header.
export function octocovCoverage(body: string): number | null {
  const lines = body.split("\n");
  const cells = (line = "") => line.split("|").slice(1, -1).map((c) => c.trim());
  const pct = (cell = "") => {
    const m = cell.match(/^\[?([\d.]+)%/);
    return m ? Number(m[1]) : null;
  };
  const row = lines.find((l) => /^\|\s*\*\*Coverage\*\*\s*\|/.test(l));
  if (row) return pct(cells(row)[2]);
  const header = lines.findIndex((l) => /^\|\s*Coverage\s*\|/.test(l));
  return header < 0 ? null : pct(cells(lines[header + 2])[0]);
}

export interface CommitStatus {
  state: string; // pending | success | failure | error
  created_at: string;
}

// Each pending → final status pair is one deployment.
export function deployments(statuses: CommitStatus[]) {
  const sorted = [...statuses].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const result: { ok: boolean; seconds: number }[] = [];
  let start: string | null = null;
  for (const s of sorted) {
    if (s.state === "pending") start ??= s.created_at;
    else if (start) {
      result.push({ ok: s.state === "success", seconds: seconds(start, s.created_at) });
      start = null;
    }
  }
  return result;
}

export function seconds(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 1000;
}

export interface Probe {
  path: string;
  ok: boolean;
  ms: number | null;
  dbLatencyMs?: number | null;
}

export interface Heartbeat {
  time: string;
  ok: boolean;
  results: Probe[];
}

export function summarizeHeartbeats(beats: Heartbeat[]) {
  const probes = beats.flatMap((b) => b.results);
  const paths = [...new Set(probes.map((p) => p.path))];
  return {
    samples: beats.length,
    up: beats.filter((b) => b.ok).length,
    first: beats[0]?.time ?? null,
    last: beats.at(-1)?.time ?? null,
    db: stats(probes.map((p) => p.dbLatencyMs)),
    paths: paths.map((path) => {
      const p = probes.filter((x) => x.path === path);
      return { path, up: p.filter((x) => x.ok).length, total: p.length, ms: stats(p.map((x) => x.ms)) };
    }),
  };
}

// The team works in New York, so sprint days run midnight to midnight there.
export const TIME_ZONE = "America/New_York";

// Minutes the zone is ahead of UTC at an instant (-300 for EST, -240 for EDT).
function offsetMinutes(ms: number, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(new Date(ms))
    .find((p) => p.type === "timeZoneName")?.value; // "GMT-05:00"
  const m = name?.match(/GMT([+-])(\d{2}):(\d{2})/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

// Midnight that starts `date` ("YYYY-MM-DD") in the zone, as epoch ms.
export function dayStart(date: string, timeZone = TIME_ZONE): number {
  const utcMidnight = Date.parse(`${date}T00:00:00Z`);
  // Two passes: the offset at the estimate is the one in force at local
  // midnight, which matters on the days clocks change.
  const estimate = utcMidnight - offsetMinutes(utcMidnight, timeZone) * 60e3;
  return utcMidnight - offsetMinutes(estimate, timeZone) * 60e3;
}

// Last millisecond of `date` in the zone.
export function dayEnd(date: string, timeZone = TIME_ZONE): number {
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  return dayStart(next, timeZone) - 1;
}

// The zone's calendar date of an instant.
export function localDate(ms: number, timeZone = TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(ms),
  );
}

export interface Issue {
  created_at: string;
  closed_at: string | null;
}

// Remaining tickets at the end of each sprint day (New York time), after a
// start row. Planned = created by the end of the first day (sprint planning);
// added = created later, shown separately so scope added mid-sprint doesn't
// read as missed work. The ideal line burns the planned tickets to 0.
export function burndown(issues: Issue[], since: string, until: string, timeZone = TIME_ZONE) {
  const start = dayStart(since, timeZone);
  const end = dayEnd(until, timeZone);
  const isPlanned = (i: Issue) => Date.parse(i.created_at) <= dayEnd(since, timeZone);
  const openAt = (t: number, list: Issue[]) =>
    list.filter((i) => Date.parse(i.created_at) <= t && !(i.closed_at && Date.parse(i.closed_at) <= t)).length;

  // Issues already closed before the sprint aren't part of it.
  const open = issues.filter((i) => !(i.closed_at && Date.parse(i.closed_at) < start));
  const planned = open.filter(isPlanned);
  const added = open.filter((i) => !isPlanned(i));
  const dates: string[] = [];
  for (let d = since; d <= until; d = new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10)) {
    dates.push(d);
  }
  const inSprint = (t: string | null) => t != null && Date.parse(t) >= start && Date.parse(t) <= end;

  return {
    planned: planned.length,
    added: added.length,
    closed: open.filter((i) => inSprint(i.closed_at)).length,
    plannedClosed: planned.filter((i) => inSprint(i.closed_at)).length,
    days: [
      { date: "start", planned: planned.length, added: 0, ideal: planned.length },
      ...dates.map((date, i) => ({
        date,
        planned: openAt(dayEnd(date, timeZone), planned),
        added: openAt(dayEnd(date, timeZone), added),
        ideal: round(planned.length * (1 - (i + 1) / dates.length)),
      })),
    ],
  };
}

// True when a test file runs against a real (in-memory) MongoDB.
export function usesDatabase(source: string): boolean {
  return /mongodb-memory-server/.test(source);
}
