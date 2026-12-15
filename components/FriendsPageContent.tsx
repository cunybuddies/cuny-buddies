"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import ConversationPanel from "@/components/chat/ConversationPanel";
import { useFriends } from "@/components/FriendsProvider";
import { campusName } from "@/lib/campuses";
import { CHAT_POLL_MS, chatAccessDenied, getUnreadFriends, unreadKey } from "@/lib/chat/client";
import { chatHref } from "@/lib/chat/model";
import { displayName, initials } from "@/lib/types";

export default function FriendsPageContent() {
  const {
    currentUserId,
    friends,
    ready,
    error: providerError,
    refreshFriends,
    revision,
  } = useFriends();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const chatPanel = useRef<HTMLDivElement>(null);
  const friendScroller = useRef<HTMLUListElement>(null);
  const [listScroll, setListScroll] = useState<"none" | "more" | "end">("none");
  const selectedId = useSearchParams().get("chat");
  const selectedFriend = ready && !providerError ? friends.find((user) => user.id === selectedId) : undefined;
  const visibleFriends = ready && !providerError && !loading && !loadError ? friends : [];
  const friendCount = visibleFriends.length;
  const unread = useQuery({
    queryKey: unreadKey(currentUserId),
    queryFn: ({ signal }) => getUnreadFriends(signal),
    enabled: ready && !providerError && friends.length > 0,
    refetchInterval: (query) => chatAccessDenied(query.state.error) ? false : CHAT_POLL_MS,
    refetchIntervalInBackground: false,
  });
  const unreadIds = new Set(chatAccessDenied(unread.error) ? [] : unread.data);
  const showUnreadDot = (friendId: string) => friendId !== selectedFriend?.id && unreadIds.has(friendId);

  useEffect(() => {
    if (selectedId && !window.matchMedia("(min-width: 64rem)").matches) {
      chatPanel.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);

  useEffect(() => {
    const list = friendScroller.current;
    if (!list) return;

    const updateScroll = () => {
      const lastScrollTop = list.scrollHeight - list.clientHeight;
      setListScroll(lastScrollTop <= 1 ? "none" : list.scrollTop >= lastScrollTop - 1 ? "end" : "more");
    };

    const resize = new ResizeObserver(updateScroll);
    resize.observe(list);
    list.addEventListener("scroll", updateScroll, { passive: true });
    updateScroll();
    return () => {
      resize.disconnect();
      list.removeEventListener("scroll", updateScroll);
    };
  }, [friendCount]);

  function scrollFriends() {
    const list = friendScroller.current;
    if (!list) return;
    const top = listScroll === "end" ? 0 : list.scrollTop + list.clientHeight - 48;
    list.scrollTo({ top });
  }

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void refreshFriends()
      .then(() => {
        if (active) {
          setLoadError(null);
          setLoading(false);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(
            cause instanceof Error ? cause.message : "Could not load friends.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [ready, revision, refreshFriends]);

  async function retryLoading() {
    setLoadError(null);
    setLoading(true);
    try {
      await refreshFriends();
    } catch (cause) {
      setLoadError(
        cause instanceof Error ? cause.message : "Could not load friends.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">Friends</h1>
      <p className="mt-1 text-muted">
        {friendCount > 0 ? `${friendCount} ${friendCount === 1 ? "friend" : "friends"}` : "People you have connected with."}
      </p>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section aria-label="Your friends" className={`grid gap-3 ${selectedId ? "order-2 lg:order-1" : ""}`}>
          {providerError ? (
            <p
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
              role="alert"
            >
              {providerError}
            </p>
          ) : !ready || loading ? (
            <div
              className="grid gap-3"
              aria-label="Loading friends"
              aria-busy="true"
            >
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-2xl border border-border bg-surface"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
              <p role="alert">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                className="mt-4 min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onClick={() => void retryLoading()}
              >
                Try again
              </Button>
            </div>
          ) : friendCount === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface px-6 py-10 text-center">
              <p className="text-muted">
                No friends yet. Find people in{" "}
                <Link
                  href="/matches"
                  className="rounded-sm font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Matches
                </Link>
                .
              </p>
            </div>
          ) : null}
          {friendCount > 0 && (
            <ul id="friends-list" ref={friendScroller} className="grid max-h-[65vh] gap-3 overflow-y-auto overscroll-contain pr-1 motion-safe:scroll-smooth">
              {visibleFriends.map((user) => (
                <li key={user.id} className={`flex min-h-24 flex-wrap items-center gap-x-2 gap-y-3 rounded-2xl border bg-surface p-4 ${selectedId === user.id ? "border-brand" : "border-border"}`}>
                  <Avatar initials={initials(user)} size="md" userId={user.id} />
                  <div className="min-w-28 flex-1">
                    <Link href={`/profile/${user.id}`} className="rounded-sm font-semibold wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                      {displayName(user)}
                    </Link>
                    <p className="text-sm text-muted">{campusName(user.campusId)}</p>
                  </div>
                  <Button
                    href={chatHref(user.id)}
                    scroll={false}
                    variant="outline"
                    aria-label={`Message ${displayName(user)}${showUnreadDot(user.id) ? ", unread messages" : ""}`}
                    aria-current={selectedId === user.id ? "page" : undefined}
                    className="gap-2 px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    Message
                    {showUnreadDot(user.id) && <span aria-hidden="true" className="size-2 rounded-full bg-brand" />}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {friendCount > 0 && listScroll !== "none" && (
            <Button
              type="button"
              variant="outline"
              aria-controls="friends-list"
              onClick={scrollFriends}
              className="gap-2 text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {listScroll === "end" ? "Back to top" : "More friends"}
              <span aria-hidden="true">{listScroll === "end" ? "↑" : "↓"}</span>
            </Button>
          )}
        </section>

        <div ref={chatPanel} className={selectedId ? "order-1 min-w-0 lg:order-2" : "min-w-0"}>
          {selectedFriend ? (
            <ConversationPanel
              key={selectedFriend.id}
              friend={selectedFriend}
              userId={currentUserId}
              unread={unreadIds.has(selectedFriend.id)}
            />
          ) : (
            <section aria-label="Chat" className="min-h-40 rounded-2xl border border-border bg-surface p-6">
              <h2 className="text-lg font-semibold">Chat</h2>
              <p className="mt-2 text-sm text-muted" role="status">
                {selectedId ? (providerError || loadError || (ready && !loading)
                  ? "This conversation is unavailable."
                  : "Loading conversation…")
                  : "Choose a friend to start chatting."}
              </p>
              {selectedId && <Link href="/friends" scroll={false} className="mt-3 inline-block text-sm font-medium text-brand hover:underline">Back to friends</Link>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
