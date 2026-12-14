// Browser side of /api/friends. Every call acts as the signed-in student.

import type { ConnectionStatus, FriendsService } from "@/lib/friends/service";
import type { User } from "@/lib/types";

async function call<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, { cache: "no-store", ...init });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("Your session ended. Sign in again.");
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Try again.");
  return body as T;
}

const get = <T>(query: string) => call<T>(`/api/friends?${query}`);
const post = async <T>(action: string, userId?: string) =>
  (
    await call<{ result: T }>("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, userId }),
    })
  ).result;

// Cards ask for their status at the same moment; they share one request.
let pendingStatuses: Promise<Record<string, ConnectionStatus>> | null = null;
function allStatuses() {
  pendingStatuses ??= get<{ statuses: Record<string, ConnectionStatus> }>("list=statuses")
    .then((body) => body.statuses)
    .finally(() => {
      pendingStatuses = null;
    });
  return pendingStatuses;
}

export const apiFriendsService: FriendsService = {
  async getStatus(userId) {
    return (await allStatuses())[userId] ?? "none";
  },
  send: (userId) => post<"sent" | "friends">("send", userId),
  accept: (userId) => post<boolean>("accept", userId),
  decline: (userId) => post<boolean>("decline", userId),
  cancel: (userId) => post<boolean>("cancel", userId),
  async listIncoming() {
    return (await get<{ users: User[] }>("list=incoming")).users;
  },
  async listFriends() {
    return (await get<{ users: User[] }>("list=friends")).users;
  },
  async unseenCount() {
    return (await get<{ count: number }>("unseen")).count;
  },
  markSeen: () => post<number>("markSeen"),
};
