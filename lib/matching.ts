// Matches a student with others on their campus by what they share: free time
// this week (from saved schedules), classes, and hobbies. Pure, so it's tested
// without a database.

import { suggestIcebreakers } from "@/lib/icebreakers";
import {
  dayOf,
  formatTime,
  freeOn,
  initialWeek,
  weekDates,
} from "@/lib/schedule/free-time";
import { MIN_FREE_MINUTES, emptySchedule, type Block, type Course, type Schedule } from "@/lib/schedule/model";
import { sharedHobbies } from "@/lib/hobbies";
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
  ideas: string[];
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

const codeOf = (c: Course) => c.code?.replace(/\s+/g, "").toUpperCase();
const meetingsOf = (c: Course) =>
  c.meetings
    .map((m) => `${[...m.days].sort().join("")} ${m.start}-${m.end}`)
    .sort()
    .join("|");

// The same class, not just the same course: the class number when both have
// it, else the section, else identical meeting times.
export function sameClass(a: Course, b: Course): boolean {
  if (!codeOf(a) || codeOf(a) !== codeOf(b)) return false;
  if (a.classNumber && b.classNumber) return a.classNumber === b.classNumber;
  if (a.section && b.section) return a.section === b.section;
  return meetingsOf(a) === meetingsOf(b);
}

// Classes both students take during the given week.
export function sharedClasses(a: Schedule, b: Schedule, dates: string[]): SharedClass[] {
  const first = dates[0];
  const last = dates.at(-1)!;
  const active = (c: Course) => c.startDate <= last && c.endDate >= first;
  const theirs = b.courses.filter(active);
  const seen = new Set<string>();
  return a.courses.flatMap((c) => {
    const key = codeOf(c);
    if (!key || !active(c) || seen.has(key) || !theirs.some((t) => sameClass(c, t))) return [];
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
  const hobbies = sharedHobbies(me.user.hobbies, other.user.hobbies);

  // Weekdays always show; a weekend day only when both are free on it.
  const freeSlots: FreeSlot[] = perDay
    .filter(({ day, blocks }) => WEEKDAYS.has(day) || blocks.length)
    .map(({ day, blocks }) => ({
      day,
      time: blocks.length
        ? blocks.map((b) => `${formatTime(b.start)}–${formatTime(b.end)}`).join(", ")
        : null,
    }));

  const ideas = suggestIcebreakers({
    fromName: me.user.firstName,
    toName: other.user.firstName,
    sharedClasses: classes.map((c) => c.name.split(" · ")[1] ?? c.name),
    sharedFreeBlocks,
    sharedHobbies: hobbies,
  });

  return {
    user: other.user,
    userId: other.user.id,
    matchPercent: score(classes.length, sharedFreeMinutes, hobbies.length),
    sharedClasses: classes,
    freeSlots,
    sharedFreeMinutes,
    sharedFreeBlocks,
    sharedHobbies: hobbies,
    idea: ideas[0],
    ideas,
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
