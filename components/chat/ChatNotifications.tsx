"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useNotify } from "@/components/NotificationProvider";
import { useUnreadChat } from "@/components/chat/ChatProvider";
import { chatHref, type UnreadThread } from "@/lib/chat/model";

export default function ChatNotifications() {
  const threads = useUnreadChat();
  const notify = useNotify();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const openFriendId = pathname === "/chat" ? searchParams.get("friend") : null;
  const previous = useRef<Map<string, UnreadThread> | null>(null);

  useEffect(() => {
    if (!threads) return;
    const last = previous.current;
    previous.current = new Map(threads.map((thread) => [thread.friendId, thread]));
    // The first snapshot populates unread counts without replaying old alerts.
    if (!last) return;
    for (const { friendId, latestMessageId, senderName, count } of [...threads].reverse()) {
      const prior = last.get(friendId);
      if (friendId === openFriendId || (prior?.latestMessageId === latestMessageId && prior.count >= count)) continue;
      notify({
        id: `message:${latestMessageId}`,
        group: `chat:${friendId}`,
        title: senderName ? `New message from ${senderName}` : "New message",
        action: { href: chatHref(friendId, latestMessageId), label: "Open message" },
      });
    }
  }, [threads, openFriendId, notify]);

  return null;
}
