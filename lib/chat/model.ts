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

export function chatHref(friendId: string) {
  return `/friends?${new URLSearchParams({ chat: friendId })}`;
}
