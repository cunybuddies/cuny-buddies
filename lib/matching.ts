// Matches a student with others on their campus by what they share: free time
// this week (from saved schedules), classes, and hobbies. Pure, so it's tested
// without a database.

import { suggestIcebreaker } from "@/lib/icebreakers";
import {
  dayOf,
  formatTime,
  freeOn,
  initialWeek,
  weekDates,
} from "@/lib/schedule/free-time";
import { MIN_FREE_MINUTES, emptySchedule, type Block, type Schedule } from "@/lib/schedule/model";
import type { FreeSlot, MatchDetail, SharedClass, User } from "@/lib/types";

export interface Interval {
  start: number;
  end: number;
}

export interface Student {
  user: User;
  schedule: Schedule | null;
}

export interface Match extends MatchDetail {
  user: User;
  sharedFreeMinutes: number;
  sharedFreeBlocks: Block[];
  sharedHobbies: string[];
}

function merge(intervals: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const i of [...intervals].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ start: i.start, end: i.end });
  }
  return out;
}

// Times both students are free, keeping pieces of at least 30 minutes.
export function overlap(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of merge(a)) {
    for (const y of merge(b)) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (end - start >= MIN_FREE_MINUTES) out.push({ start, end });
    }
  }
  return merge(out);
}

const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// Hobbies both list, in the other student's spelling.
export function commonHobbies(mine: string[], theirs: string[]): string[] {
  const own = new Set(mine.map(normalize).filter(Boolean));
  const seen = new Set<string>();
  return theirs.filter((h) => {
    const key = normalize(h);
    if (!key || !own.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Courses (by code) both students take during the given week.
export function sharedClasses(a: Schedule, b: Schedule, dates: string[]): SharedClass[] {
  const first = dates[0];
  const last = dates.at(-1)!;
  const activeCodes = (s: Schedule) =>
    new Set(
      s.courses
        .filter((c) => c.code && c.startDate <= last && c.endDate >= first)
        .map((c) => c.code!.replace(/\s+/g, "").toUpperCase()),
    );
  const theirs = activeCodes(b);
  const seen = new Set<string>();
  return a.courses.flatMap((c) => {
    const key = c.code?.replace(/\s+/g, "").toUpperCase();
    if (!key || !theirs.has(key) || seen.has(key) || c.startDate > last || c.endDate < first) return [];
    seen.add(key);
    const meets = c.meetings
      .map((m) => `${m.days.join(" & ")} ${formatTime(m.start)}–${formatTime(m.end)}`)
      .join(", ");
    return [{ name: c.title ? `${c.code} · ${c.title}` : c.code!, meets }];
  });
}

// 40 points for classes (30 for one, 40 for two or more), 40 for free time
// together (full at 5 hours a week), 20 for hobbies (7 each).
export function score(classes: number, freeMinutes: number, hobbies: number): number {
  const classPoints = classes >= 2 ? 40 : classes * 30;
  const freePoints = Math.min(freeMinutes / 300, 1) * 40;
  const hobbyPoints = Math.min(hobbies * 7, 20);
  return Math.round(classPoints + freePoints + hobbyPoints);
}

const WEEKDAYS = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]);

export function matchStudent(me: Student, other: Student, today: string): Match {
  const mine = me.schedule ?? emptySchedule();
  const dates = weekDates(initialWeek(mine, today));
  const both = me.schedule && other.schedule;

  const perDay = dates.map((date) => ({
    date,
    day: dayOf(date),
    blocks: both ? overlap(freeOn(me.schedule!, date), freeOn(other.schedule!, date)) : [],
  }));
  const sharedFreeBlocks = perDay.flatMap(({ day, blocks }) => blocks.map((b) => ({ day, ...b })));
  const sharedFreeMinutes = sharedFreeBlocks.reduce((sum, b) => sum + b.end - b.start, 0);
  const classes = both ? sharedClasses(me.schedule!, other.schedule!, dates) : [];
  const hobbies = commonHobbies(me.user.hobbies, other.user.hobbies);

  // Weekdays always show; a weekend day only when both are free on it.
  const freeSlots: FreeSlot[] = perDay
    .filter(({ day, blocks }) => WEEKDAYS.has(day) || blocks.length)
    .map(({ day, blocks }) => ({
      day,
      time: blocks.length
        ? blocks.map((b) => `${formatTime(b.start)}–${formatTime(b.end)}`).join(", ")
        : null,
    }));

  return {
    user: other.user,
    userId: other.user.id,
    matchPercent: score(classes.length, sharedFreeMinutes, hobbies.length),
    sharedClasses: classes,
    freeSlots,
    sharedFreeMinutes,
    sharedFreeBlocks,
    sharedHobbies: hobbies,
    idea: suggestIcebreaker({
      fromName: me.user.firstName,
      toName: other.user.firstName,
      sharedClasses: classes.map((c) => c.name.split(" · ")[1] ?? c.name),
      sharedFreeBlocks,
      sharedHobbies: hobbies,
    }),
  };
}

// Best matches first: by score, then by free time together.
export function matchStudents(me: Student, others: Student[], today: string): Match[] {
  return others
    .map((other) => matchStudent(me, other, today))
    .sort((a, b) => b.matchPercent - a.matchPercent || b.sharedFreeMinutes - a.sharedFreeMinutes);
}

// The calendar date in New York (where CUNY is), so "this week" doesn't jump
// a day early on a server running in UTC.
export function todayInNewYork(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
