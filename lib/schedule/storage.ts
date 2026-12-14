// Keeps the schedule in this browser and sends a copy to the signed-in
// account (POST /api/schedule). The browser copy is stored with its owner's
// user id, and `owner` is the signed-in user's id (null when signed out), so
// one user never sees or uploads another's copy on a shared browser.

import { scheduleSchema, type Schedule } from "@/lib/schedule/model";

const KEY = "cuny-buddies:schedule";

let lastUpload = 0;
// Uploads go out one at a time, so the server saves them in the order they
// were made, not the order they arrive.
let uploads: Promise<unknown> = Promise.resolve();

// This browser's copy, if it belongs to `owner`. A copy from another user
// (session expired, no logout) or from before copies had an owner is cleared.
export function loadSchedule(owner: string | null): Schedule | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw);
    const parsed = scheduleSchema.safeParse(stored?.schedule);
    if (owner && stored?.owner === owner && parsed.success) return parsed.data;
    if (stored?.owner !== owner) localStorage.removeItem(KEY);
    return null;
  } catch {
    return null;
  }
}

// Throws when the browser refuses to store it (private mode, full storage).
function keepCopy(owner: string, schedule: Schedule): void {
  localStorage.setItem(KEY, JSON.stringify({ owner, schedule }));
}

// Run at logout, so the next person to sign in on this browser doesn't see
// this schedule or save it to their own account.
export function clearSchedule(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored to clear.
  }
}

// The account's schedule, also kept in this browser. Null when the account
// has none, or when the request fails (signed out, offline).
export async function fetchSchedule(owner: string | null): Promise<Schedule | null> {
  try {
    const response = await fetch("/api/schedule");
    if (!response.ok) return null;
    const parsed = scheduleSchema.safeParse((await response.json()).schedule);
    if (!parsed.success) return null;
    try {
      if (owner) keepCopy(owner, parsed.data);
    } catch {
      // Still usable for this visit.
    }
    return parsed.data;
  } catch {
    return null;
  }
}

// The account's schedule when there is one, so a stale copy in this browser
// (edited since on another device) doesn't win. Falls back to this browser's
// copy when signed out or offline.
export async function loadPreferredSchedule(owner: string | null): Promise<Schedule | null> {
  return (await fetchSchedule(owner)) ?? loadSchedule(owner);
}

// "invalid" means the schedule itself doesn't fit the model; "unavailable"
// means the browser refused to store it (private mode, full storage). Either
// way a valid schedule is still sent to the account, and `onUpload` gets
// whether the account saved it, for the latest save only.
export function saveSchedule(
  owner: string | null,
  schedule: Schedule,
  onUpload?: (saved: boolean) => void,
): "saved" | "invalid" | "unavailable" {
  const parsed = scheduleSchema.safeParse(schedule);
  if (!parsed.success) return "invalid";
  const body = JSON.stringify(parsed.data);
  const upload = ++lastUpload;
  const request = uploads.then(() =>
    fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  );
  uploads = request.catch(() => undefined);
  void request
    .then((response) => response.ok, () => false)
    .then((saved) => {
      if (upload === lastUpload) onUpload?.(saved);
    });
  if (!owner) return "unavailable";
  try {
    keepCopy(owner, parsed.data);
    return "saved";
  } catch {
    return "unavailable";
  }
}

// Why the latest change isn't safe to leave yet, or null. `saveState` is the
// last saveSchedule result ("idle" before any change); `accountSaved` is the
// upload result, null while it is still in progress.
export function unsavedReason(
  saveState: ReturnType<typeof saveSchedule> | "idle",
  accountSaved: boolean | null,
): string | null {
  if (saveState === "idle") return null;
  if (saveState === "invalid") {
    return "Your latest change isn't saved yet. Fix the problem above before finishing.";
  }
  if (accountSaved === null) return "Still saving your schedule. Wait a moment, then finish.";
  if (!accountSaved) return "Your schedule isn't saved to your account yet. Select Try again, then finish.";
  return null;
}
