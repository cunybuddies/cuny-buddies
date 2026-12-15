// Suggested first messages. User research (docs/) found that "nobody wants to
// go first", so the app offers an opener built from what two students share.

import { formatTime } from "@/lib/schedule/free-time";
import type { Block } from "@/lib/schedule/model";

export type SharedContext = {
  fromName: string; // the student sending the message
  toName: string; // the classmate receiving it
  sharedClasses?: string[];
  sharedFreeBlocks?: Block[];
  sharedHobbies?: string[];
};

const ACTIVITIES = ["grab coffee", "study together", "get lunch"] as const;

export function formatBlock(block: Block): string {
  return `${block.day} ${formatTime(block.start)}–${formatTime(block.end)}`;
}

// Seeded from both names, so the same pair always gets the same activity and
// the suggestion doesn't change every time the screen renders.
export function pickActivity(fromName: string, toName: string): string {
  let sum = 0;
  for (const ch of `${fromName}|${toName}`) sum += ch.charCodeAt(0);
  return ACTIVITIES[sum % ACTIVITIES.length];
}

export function suggestIcebreaker(ctx: SharedContext): string {
  return suggestIcebreakers(ctx)[0];
}

export function suggestIcebreakers(ctx: SharedContext): [string, ...string[]] {
  const name = ctx.toName.trim() || "there";
  const course = ctx.sharedClasses?.[0];
  const block = ctx.sharedFreeBlocks?.[0];
  const freeTime = block ? formatBlock(block) : undefined;
  const hobby = ctx.sharedHobbies?.[0];
  const activity = pickActivity(ctx.fromName.trim(), name);

  let opener: string;
  if (course && freeTime) {
    opener = `Hi ${name}! We're both in ${course} and free ${freeTime}. Want to ${activity}?`;
  } else if (course) {
    opener = `Hi ${name}! We're both in ${course}. Want to ${activity} sometime this week?`;
  } else if (freeTime && hobby) {
    opener = `Hi ${name}! We both like ${hobby} and we're free ${freeTime}. Want to meet up?`;
  } else if (freeTime) {
    opener = `Hi ${name}! We're both free ${freeTime}. Want to ${activity}?`;
  } else if (hobby) {
    opener = `Hi ${name}! I saw you're into ${hobby} too. How did you get into it?`;
  } else {
    opener = `Hi ${name}! I'm also at CUNY. What are you studying?`;
  }

  const starters: [string, ...string[]] = [opener];
  if (course) starters.push(`Hey ${name}, want to compare notes from ${course} sometime?`);
  if (freeTime) starters.push(`Hey ${name}, are you up for a study break ${freeTime}?`);
  if (hobby) starters.push(`Hey ${name}! Have you met anyone else on campus who's into ${hobby} too?`);
  starters.push(`Hey ${name}! How's your semester going?`, `Hi ${name}! What's your favorite spot on campus?`);
  return starters;
}
