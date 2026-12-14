import { describe, expect, it } from "vitest";
import {
  matchStudent,
  matchStudents,
  overlap,
  score,
  sharedClasses,
  todayInNewYork,
  type Student,
} from "@/lib/matching";
import { emptySchedule, type Course, type Schedule } from "@/lib/schedule/model";
import type { User } from "@/lib/types";

const user = (id: string, firstName: string, hobbies: string[] = []): User => ({
  id,
  firstName,
  lastName: "Test",
  showLastInitialOnly: true,
  age: 20,
  gender: "female",
  showGender: false,
  campusId: "ccny",
  majors: ["Computer Science"],
  year: "Junior",
  hobbies,
  clubs: [],
  lookingFor: ["Friends"],
  socials: [],
});

const course = (code: string, meetings: Course["meetings"], title?: string): Course => ({
  code,
  title,
  startDate: "2026-08-28",
  endDate: "2026-12-21",
  meetings,
});

const schedule = (courses: Course[], extra: Partial<Schedule> = {}): Schedule => ({
  ...emptySchedule("schedule-builder"),
  courses,
  ...extra,
});

// Wednesday of a teaching week: Dec 13–19, 2026.
const TODAY = "2026-12-16";

describe("overlap", () => {
  it("keeps shared stretches of 30+ minutes", () => {
    expect(
      overlap(
        [{ start: 600, end: 720 }],
        [
          { start: 690, end: 800 }, // 30 min shared
          { start: 540, end: 610 }, // 10 min shared
        ],
      ),
    ).toEqual([{ start: 690, end: 720 }]);
  });

  it("merges each side's blocks first", () => {
    expect(overlap([{ start: 600, end: 660 }, { start: 650, end: 720 }], [{ start: 600, end: 720 }])).toEqual([
      { start: 600, end: 720 },
    ]);
  });
});

describe("sharedClasses", () => {
  it("matches by course code during the week, ignoring spacing and case", () => {
    const a = schedule([course("CSC 30400", [{ days: ["Mon", "Wed"], start: 750, end: 825 }], "Theory")]);
    const b = schedule([course("csc30400", [{ days: ["Mon", "Wed"], start: 750, end: 825 }])]);
    expect(sharedClasses(a, b, ["2026-12-13", "2026-12-19"])).toEqual([
      { name: "CSC 30400 · Theory", meets: "Mon & Wed 12:30 PM–1:45 PM" },
    ]);
  });

  it("doesn't count different sections of the same course", () => {
    const mw = [{ days: ["Mon", "Wed"] as const, start: 570, end: 645 }].map((m) => ({ ...m, days: [...m.days] }));
    const tth = [{ days: ["Tue", "Thu"] as const, start: 1020, end: 1095 }].map((m) => ({ ...m, days: [...m.days] }));
    const week = ["2026-12-13", "2026-12-19"];
    // Different meeting times, no section info.
    expect(sharedClasses(schedule([course("CSC 30400", mw)]), schedule([course("CSC 30400", tth)]), week)).toEqual([]);
    // Same times but different class numbers, or different sections.
    const withIds = (classNumber: string, section: string) => ({ ...course("CSC 30400", mw), classNumber, section });
    expect(sharedClasses(schedule([withIds("18506", "R")]), schedule([withIds("18507", "R")]), week)).toEqual([]);
    expect(sharedClasses(schedule([{ ...course("CSC 30400", mw), section: "R" }]), schedule([{ ...course("CSC 30400", mw), section: "T" }]), week)).toEqual([]);
    // Same class number counts even if a meeting was parsed differently.
    expect(sharedClasses(schedule([withIds("18506", "R")]), schedule([{ ...withIds("18506", "R"), meetings: tth }]), week)).toHaveLength(1);
  });

  it("skips a course that isn't running that week", () => {
    const ended = { ...course("CSC 30400", [{ days: ["Mon"], start: 600, end: 700 }]), endDate: "2026-10-01" };
    expect(sharedClasses(schedule([ended]), schedule([ended]), ["2026-12-13", "2026-12-19"])).toEqual([]);
  });
});

describe("score", () => {
  it("weights classes, free time, and hobbies, capped at 100", () => {
    expect(score(0, 0, 0)).toBe(0);
    expect(score(1, 150, 1)).toBe(30 + 20 + 7);
    expect(score(3, 600, 5)).toBe(100);
  });
});

describe("matchStudent", () => {
  // Both: CSC 30400 Mon/Wed 12:30–1:45. Me: also Mon 4:00–5:50.
  // Them: also Mon 3:00–4:00, and they added free time Fri 10–11.
  const me: Student = {
    user: user("me", "Ron", ["Chess"]),
    schedule: schedule([
      course("CSC 30400", [{ days: ["Mon", "Wed"], start: 750, end: 825 }], "Theory"),
      course("CHEM 10301", [{ days: ["Mon"], start: 960, end: 1070 }]),
    ], { addedFree: [{ day: "Fri", start: 600, end: 660 }] }),
  };
  const them: Student = {
    user: user("t1", "Maya", ["chess", "Music"]),
    schedule: schedule([
      course("CSC 30400", [{ days: ["Mon", "Wed"], start: 750, end: 825 }]),
      course("ENG 21000", [{ days: ["Mon"], start: 900, end: 960 }]),
    ], { addedFree: [{ day: "Fri", start: 630, end: 720 }] }),
  };

  it("finds shared free time, classes, and hobbies for the current week", () => {
    const m = matchStudent(me, them, TODAY);
    // Mon: I'm free 1:45–4:00 (between classes); they're free 1:45–3:00.
    // Fri: overlap of 10–11 and 10:30–12 is 30 minutes.
    expect(m.sharedFreeBlocks).toEqual([
      { day: "Mon", start: 825, end: 900 },
      { day: "Fri", start: 630, end: 660 },
    ]);
    expect(m.sharedFreeMinutes).toBe(105);
    expect(m.sharedClasses.map((c) => c.name)).toEqual(["CSC 30400 · Theory"]);
    expect(m.sharedHobbies).toEqual(["chess"]);
    expect(m.matchPercent).toBe(score(1, 105, 1));
    expect(m.freeSlots).toEqual([
      { day: "Mon", time: "1:45 PM–3:00 PM" },
      { day: "Tue", time: null },
      { day: "Wed", time: null },
      { day: "Thu", time: null },
      { day: "Fri", time: "10:30 AM–11:00 AM" },
    ]);
    expect(m.idea).toContain("Maya");
    expect(m.idea).toContain("Theory");
  });

  it("still matches on hobbies when a schedule is missing", () => {
    const m = matchStudent(me, { ...them, schedule: null }, TODAY);
    expect(m.sharedFreeBlocks).toEqual([]);
    expect(m.sharedClasses).toEqual([]);
    expect(m.matchPercent).toBe(7);
  });

  it("orders matches best first", () => {
    const stranger: Student = { user: user("t2", "Leo"), schedule: null };
    expect(matchStudents(me, [stranger, them], TODAY).map((m) => m.userId)).toEqual(["t1", "t2"]);
  });
});

describe("todayInNewYork", () => {
  it("uses the New York date, not UTC", () => {
    // 11 PM in New York on Dec 13 is already Dec 14 in UTC.
    expect(todayInNewYork(new Date("2026-12-14T04:00:00Z"))).toBe("2026-12-13");
  });
});
