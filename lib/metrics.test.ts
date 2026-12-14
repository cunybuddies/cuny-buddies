import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  burndown,
  dayEnd,
  dayStart,
  deployments,
  formatStats,
  localDate,
  octocovCoverage,
  percent,
  stats,
  summarizeHeartbeats,
  usesDatabase,
} from "@/lib/metrics";

describe("stats", () => {
  it("computes mean, median, nearest-rank p95, and range, ignoring non-numbers", () => {
    expect(stats([4, null, 1, 3, 2, undefined, NaN])).toEqual({
      n: 4, mean: 2.5, median: 2.5, p95: 4, min: 1, max: 4,
    });
    expect(stats([5, 1, 3])?.median).toBe(3);
    expect(stats([])).toBeNull();
  });

  it("formats stats and percents", () => {
    expect(formatStats(stats([1, 2]), "s")).toBe("mean 1.5s, median 1.5s, p95 2s, range 1–2s (n=2)");
    expect(formatStats(null, "ms")).toBe("no data");
    expect(percent(1, 3)).toBe("33.3%");
    expect(percent(0, 0)).toBe("n/a");
  });
});

// Real Octocov comments from #17 (compared with main) and #14 (no main report yet).
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("octocovCoverage", () => {
  it("reads the PR's coverage, not main's, when compared with main", () => {
    expect(octocovCoverage(fixture("octocov-diff.md"))).toBe(21.3); // main is 20.8%
  });

  it("reads the only coverage cell when there is no main report", () => {
    expect(octocovCoverage(fixture("octocov-first.md"))).toBe(20.8);
  });

  it("returns null without a coverage table", () => {
    expect(octocovCoverage("no table")).toBeNull();
  });
});

describe("deployments", () => {
  it("pairs each pending status with the next final one, in time order", () => {
    expect(
      deployments([
        { state: "success", created_at: "2026-11-10T00:00:30Z" },
        { state: "pending", created_at: "2026-11-10T00:00:00Z" },
        { state: "pending", created_at: "2026-11-10T01:00:00Z" },
        { state: "failure", created_at: "2026-11-10T01:00:10Z" },
        { state: "success", created_at: "2026-11-10T02:00:00Z" }, // no pending before it
      ]),
    ).toEqual([
      { ok: true, seconds: 30 },
      { ok: false, seconds: 10 },
    ]);
  });
});

describe("summarizeHeartbeats", () => {
  it("computes uptime per run and per path, and DB latency", () => {
    const s = summarizeHeartbeats([
      {
        time: "t1",
        ok: true,
        results: [
          { path: "/api/health", ok: true, ms: 100, dbLatencyMs: 10 },
          { path: "/", ok: true, ms: 50 },
        ],
      },
      {
        time: "t2",
        ok: false,
        results: [
          { path: "/api/health", ok: false, ms: 300, dbLatencyMs: null },
          { path: "/", ok: true, ms: 70 },
        ],
      },
    ]);
    expect(s).toMatchObject({ samples: 2, up: 1, first: "t1", last: "t2" });
    expect(s.db?.mean).toBe(10);
    expect(s.paths).toEqual([
      { path: "/api/health", up: 1, total: 2, ms: expect.objectContaining({ mean: 200 }) },
      { path: "/", up: 2, total: 2, ms: expect.objectContaining({ mean: 60 }) },
    ]);
  });
});

describe("New York days", () => {
  it("finds midnight in EST, EDT, and on the days clocks change", () => {
    expect(new Date(dayStart("2026-11-10")).toISOString()).toBe("2026-11-10T05:00:00.000Z");
    expect(new Date(dayStart("2026-07-01")).toISOString()).toBe("2026-07-01T04:00:00.000Z");
    expect(new Date(dayStart("2026-11-01")).toISOString()).toBe("2026-11-01T04:00:00.000Z"); // still EDT at midnight
    expect(new Date(dayStart("2026-03-08")).toISOString()).toBe("2026-03-08T05:00:00.000Z"); // still EST at midnight
    expect(new Date(dayEnd("2026-11-23")).toISOString()).toBe("2026-11-24T04:59:59.999Z");
  });

  it("dates an evening timestamp by the New York calendar", () => {
    expect(localDate(Date.parse("2026-11-24T03:25:00Z"))).toBe("2026-11-23");
  });
});

describe("burndown", () => {
  it("burns planned tickets down by New York day, with added ones shown apart", () => {
    const b = burndown(
      [
        // Planned. Closed 9 PM Nov 11 in New York, which is Nov 12 in UTC.
        { created_at: "2026-11-10T14:00:00Z", closed_at: "2026-11-12T02:00:00Z" },
        { created_at: "2026-11-10T20:00:00Z", closed_at: null }, // planned, still open
        { created_at: "2026-11-11T15:00:00Z", closed_at: "2026-11-13T03:00:00Z" }, // added mid-sprint
      ],
      "2026-11-10",
      "2026-11-12",
    );
    expect(b).toMatchObject({ planned: 2, added: 1, closed: 2, plannedClosed: 1 });
    expect(b.days).toEqual([
      { date: "start", planned: 2, added: 0, ideal: 2 },
      { date: "2026-11-10", planned: 2, added: 0, ideal: 1.3 },
      { date: "2026-11-11", planned: 1, added: 1, ideal: 0.7 },
      { date: "2026-11-12", planned: 1, added: 0, ideal: 0 },
    ]);
  });
});

describe("burndown scope", () => {
  it("leaves out milestone issues closed before the sprint", () => {
    const b = burndown(
      [
        { created_at: "2026-11-01T14:00:00Z", closed_at: "2026-11-05T14:00:00Z" }, // last sprint
        { created_at: "2026-11-01T14:00:00Z", closed_at: null },
      ],
      "2026-11-10",
      "2026-11-11",
    );
    expect(b).toMatchObject({ planned: 1, added: 0, closed: 0 });
    expect(b.days[0]).toEqual({ date: "start", planned: 1, added: 0, ideal: 1 });
    expect(b.days[1].planned).toBe(1);
  });
});

describe("usesDatabase", () => {
  it("spots test files that start an in-memory MongoDB", () => {
    expect(usesDatabase('import { MongoMemoryServer } from "mongodb-memory-server";')).toBe(true);
    expect(usesDatabase('import { describe } from "vitest";')).toBe(false);
  });
});
