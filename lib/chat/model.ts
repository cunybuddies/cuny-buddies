export const CHAT_MESSAGE_LIMIT = 2_000;

export type ChatMessage = {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
};

export type ChatPage = {
  messages: ChatMessage[];
  nextBefore: string | null;
};

export type UnreadThread = {
  friendId: string;
  count: number;
  latestMessageId: string;
  senderName: string | null;
};

export function chatHref(friendId: string, messageId?: string) {
  const query = new URLSearchParams({ friend: friendId });
  if (messageId) query.set("message", messageId);
  return `/chat?${query}`;
}
