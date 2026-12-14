// Browser side of /api/profile, shared by onboarding and the profile editor.

import type { User } from "@/lib/types";

// Saves the profile to the account. Returns an error message, or null on success.
export async function saveProfileToAccount(user: User): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...user, id: undefined }), // the server uses the signed-in id
    });
  } catch {
    return "We couldn't reach the server. Check your connection and try again.";
  }
  if (res.ok) return null;
  if (res.status === 401) return "Your session ended. Sign in again to save your profile.";
  if (res.status === 409) return "We couldn't find your account. Sign out and sign in again.";
  if (res.status === 400) {
    const body = (await res.json().catch(() => null)) as { issues?: { path?: (string | number)[] }[] } | null;
    const fields = [...new Set((body?.issues ?? []).map((i) => String(i.path?.[0] ?? "")).filter(Boolean))];
    return fields.length
      ? `Check these fields and try again: ${fields.join(", ")}.`
      : "Some of your answers aren't valid. Check them and try again.";
  }
  return "We couldn't save your profile. Try again in a moment.";
}

export interface AccountProfile {
  userId: string;
  profile: User | null;
  account: { firstName: string; lastName: string } | null;
}

// The browser's copy of an unfinished profile, tagged with its owner so a
// shared computer never hands one student's answers to another.
const DRAFT_KEY = "cuny-buddies:profile";

export function saveDraft(user: User, ownerId: string | null): void {
  if (!ownerId) return;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...user, ownerId }));
  } catch {
    // Optional: the account copy is what matters.
  }
}

export function loadDraft(ownerId: string): User | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as (User & { ownerId?: string }) | null;
    if (
      !parsed ||
      parsed.ownerId !== ownerId ||
      typeof parsed.firstName !== "string" ||
      typeof parsed.lastName !== "string" ||
      !Array.isArray(parsed.majors) ||
      !Array.isArray(parsed.socials)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// The saved profile and the login account's names, or null if signed out or offline.
export async function fetchAccountProfile(): Promise<AccountProfile | null> {
  try {
    const res = await fetch("/api/profile", { cache: "no-store" });
    return res.ok ? ((await res.json()) as AccountProfile) : null;
  } catch {
    return null;
  }
}
