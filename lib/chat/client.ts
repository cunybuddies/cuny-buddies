import type { ChatMessage, ChatPage, UnreadThread } from "@/lib/chat/model";

export const CHAT_POLL_MS = 5_000;

export const unreadKey = (userId: string) => ["chat", userId, "unread"] as const;
export const recentChatsKey = (userId: string) => ["chat", userId, "recent"] as const;
export const conversationKey = (userId: string, friendId: string) =>
  ["chat", userId, "conversation", friendId] as const;

class ChatApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function chatAccessDenied(error: unknown) {
  return error instanceof ChatApiError && (error.status === 401 || error.status === 403);
}

export function retryChatQuery(failureCount: number, error: Error) {
  return failureCount < 1 && (!(error instanceof ChatApiError) || error.status >= 500);
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ChatApiError(response.status, body?.error ?? "Chat is unavailable. Try again.");
  }
  return response.json();
}

export async function getUnreadThreads(signal: AbortSignal) {
  const result = await request<{ threads: UnreadThread[] }>("/api/chat/unread", { signal });
  return result.threads;
}

export async function getRecentChatFriends(signal: AbortSignal) {
  const result = await request<{ friendIds: string[] }>("/api/chat", { signal });
  return result.friendIds;
}

function threadUrl(friendId: string) {
  return `/api/chat/${encodeURIComponent(friendId)}`;
}

export function getChatPage(friendId: string, before: string | null, signal: AbortSignal) {
  const query = before ? `?${new URLSearchParams({ before })}` : "";
  return request<ChatPage>(`${threadUrl(friendId)}${query}`, { signal });
}

export async function getChatMessage(friendId: string, messageId: string, signal: AbortSignal) {
  const query = new URLSearchParams({ message: messageId });
  const result = await request<{ message: ChatMessage }>(`${threadUrl(friendId)}?${query}`, { signal });
  return result.message;
}

export async function getChatSuggestions(friendId: string, signal: AbortSignal) {
  const result = await request<{ suggestions: unknown }>(`${threadUrl(friendId)}?suggestion=1`, { signal });
  if (!isChatSuggestionList(result.suggestions)) throw new Error("Could not load chat suggestions.");
  return result.suggestions;
}

export function isChatSuggestionList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export async function postChatMessage(friendId: string, input: { text: string; retryKey: string }) {
  const result = await request<{ message: ChatMessage }>(threadUrl(friendId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return result.message;
}

export function readChatThrough(friendId: string, through: string) {
  return request<{ read: boolean }>(threadUrl(friendId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ through }),
  });
}

export function mergeMessages(loaded: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(loaded.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

// Keep the previous server snapshot as the anchor. A just-sent message in
// the cache can overlap the new page even when messages before it were missed.
export async function syncLatestMessages(
  previousLatest: string | null,
  loadPage: (before: string | null) => Promise<ChatPage>,
) {
  const first = await loadPage(null);
  const pages = [first.messages];
  let page = first;
  while (previousLatest && page.nextBefore && !page.messages.some((message) => message.id === previousLatest)) {
    page = await loadPage(page.nextBefore);
    pages.push(page.messages);
  }
  return {
    messages: pages.reverse().flat(),
    latest: first.messages.at(-1)?.id ?? null,
    nextBefore: page.nextBefore,
  };
}
