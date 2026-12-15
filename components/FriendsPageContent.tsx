"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import { useFriendList } from "@/components/useFriendList";
import { campusName } from "@/lib/campuses";
import { chatHref } from "@/lib/chat/model";
import { displayName, initials } from "@/lib/types";

export default function FriendsPageContent() {
  const { friends, loading, error, retry } = useFriendList();
  const friendScroller = useRef<HTMLUListElement>(null);
  const [listScroll, setListScroll] = useState<"none" | "more" | "end">("none");
  const visibleFriends = loading || error ? [] : friends;
  const friendCount = visibleFriends.length;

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

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">Friends</h1>
      <p className="mt-1 text-muted">
        {friendCount > 0 ? `${friendCount} ${friendCount === 1 ? "friend" : "friends"}` : "People you have connected with."}
      </p>

      <section aria-label="Your friends" className="mt-6 grid gap-3">
        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
            <p role="alert">{error}</p>
            {retry && (
              <Button type="button" variant="outline" className="mt-4" onClick={() => void retry()}>
                Try again
              </Button>
            )}
          </div>
        ) : loading ? (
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
          <ul id="friends-list" ref={friendScroller} className="grid max-h-[65vh] gap-3 overflow-y-auto overscroll-contain pr-1 motion-safe:scroll-smooth lg:grid-cols-2">
            {visibleFriends.map((user) => (
              <li key={user.id} className="flex min-h-24 flex-wrap items-center gap-x-2 gap-y-3 rounded-2xl border border-border bg-surface p-4">
                <Avatar initials={initials(user)} size="md" userId={user.id} />
                <div className="min-w-28 flex-1">
                  <Link href={`/profile/${user.id}`} className="rounded-sm font-semibold wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                    {displayName(user)}
                  </Link>
                  <p className="text-sm text-muted">{campusName(user.campusId)}</p>
                </div>
                <Button
                  href={chatHref(user.id)}
                  variant="outline"
                  aria-label={`Message ${displayName(user)}`}
                  className="gap-2 px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Message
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
    </div>
  );
}
