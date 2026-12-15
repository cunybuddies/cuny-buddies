"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import { useUnreadChat } from "@/components/chat/ChatProvider";
import ConversationPanel from "@/components/chat/ConversationPanel";
import { useFriendList } from "@/components/useFriendList";
import { CHAT_POLL_MS, chatAccessDenied, getRecentChatFriends, recentChatsKey } from "@/lib/chat/client";
import { chatHref } from "@/lib/chat/model";
import { displayName, initials } from "@/lib/types";

export default function ChatPageContent() {
  const { currentUserId, friends, loading, error, retry } = useFriendList();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("friend");
  const messageId = searchParams.get("message");
  const selectedFriend = friends.find(({ id }) => id === selectedId);
  const threads = useUnreadChat();
  const recentChats = useQuery({
    queryKey: recentChatsKey(currentUserId),
    queryFn: ({ signal }) => getRecentChatFriends(signal),
    enabled: friends.length > 0,
    refetchInterval: (query) => chatAccessDenied(query.state.error) ? false : CHAT_POLL_MS,
  });
  const orderUnavailable = friends.length > 0 && recentChats.isError && !recentChats.data;
  const listError = error ?? (orderUnavailable ? "Could not load conversations." : null);
  const retryList = error ? retry : recentChats.refetch;
  const unreadByFriend = new Map(threads?.map(({ friendId, count }) => [friendId, count]));
  const rankByFriend = new Map(recentChats.data?.map((friendId, index) => [friendId, index]));
  const unmessagedRank = rankByFriend.size;
  const sortedFriends = [...friends].sort((a, b) =>
    (rankByFriend.get(a.id) ?? unmessagedRank) - (rankByFriend.get(b.id) ?? unmessagedRank)
  );
  const panel = useRef<HTMLDivElement>(null);
  const activeFriendId = selectedFriend?.id;

  useEffect(() => {
    if (activeFriendId && !window.matchMedia("(min-width: 64rem)").matches) {
      panel.current?.scrollIntoView({ block: "nearest" });
    }
  }, [activeFriendId]);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">Chat</h1>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
        <section aria-labelledby="chat-list-title" className={`min-w-0 rounded-2xl border border-border bg-surface ${selectedId ? "order-2 lg:order-1" : ""}`}>
          <h2 id="chat-list-title" className="border-b border-border px-4 py-3 text-base font-semibold">Conversations</h2>
          {listError ? (
            <div className="p-4">
              <p role="alert" className="text-sm text-red-800">{listError}</p>
              {retryList && (
                <Button type="button" variant="outline" className="mt-3" onClick={() => void retryList()}>
                  Try again
                </Button>
              )}
            </div>
          ) : loading || (friends.length > 0 && recentChats.isPending) ? (
            <p role="status" className="p-4 text-sm text-muted">Loading conversations…</p>
          ) : friends.length === 0 ? (
            <p className="p-4 text-sm text-muted">
              Add friends in <Link href="/matches" className="font-semibold text-brand-hover hover:underline">Matches</Link> to start chatting.
            </p>
          ) : (
            <ul className="grid max-h-[65vh] gap-1 overflow-y-auto overscroll-contain p-2">
              {sortedFriends.map((friend) => {
                const name = displayName(friend);
                const count = unreadByFriend.get(friend.id) ?? 0;
                const active = friend.id === selectedId;
                return (
                  <li key={friend.id}>
                    <Link
                      href={chatHref(friend.id)}
                      scroll={false}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-brand ${active ? "bg-brand-soft text-brand-soft-fg" : "hover:bg-bg"}`}
                    >
                      <Avatar initials={initials(friend)} size="sm" userId={friend.id} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                      {count > 0 && (
                        <>
                          <span aria-hidden="true" className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{count}</span>
                          <span className="sr-only">{count} unread {count === 1 ? "message" : "messages"}</span>
                        </>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div ref={panel} className={`min-w-0 ${selectedId ? "order-1 lg:order-2" : "hidden lg:block"}`}>
          {selectedFriend ? (
            <ConversationPanel
              key={selectedFriend.id}
              friend={selectedFriend}
              userId={currentUserId}
              unread={unreadByFriend.has(selectedFriend.id)}
              messageId={messageId}
            />
          ) : (
            <section aria-label="Conversation" className="min-h-40 rounded-2xl border border-border bg-surface p-6">
              <p className="text-sm text-muted" role="status">
                {selectedId
                  ? (loading && !error ? "Loading conversation…" : "This conversation is unavailable.")
                  : "Choose a friend to start chatting."}
              </p>
              {selectedId && (
                <Link href="/chat" scroll={false} className="mt-3 inline-block text-sm font-medium text-brand-hover hover:underline">
                  Back to chats
                </Link>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
