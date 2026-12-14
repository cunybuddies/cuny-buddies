"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import { useFriends } from "@/components/FriendsProvider";
import { campusName } from "@/lib/campuses";
import { displayName, initials } from "@/lib/types";

export default function FriendsPageContent() {
  const {
    friends,
    ready,
    error: providerError,
    refreshFriends,
    revision,
  } = useFriends();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void refreshFriends()
      .then(() => {
        if (active) setLoading(false);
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
        People you have connected with.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
        <section aria-label="Your friends">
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
          ) : friends.length === 0 ? (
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
          ) : (
            <ul className="grid gap-3">
              {friends.map((user) => (
                <li key={user.id}>
                  <Link
                    href={`/profile/${user.id}`}
                    className="flex min-h-24 items-center gap-4 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    <Avatar initials={initials(user)} size="md" userId={user.id} />
                    <div className="min-w-0">
                      <p className="font-semibold">{displayName(user)}</p>
                      <p className="text-sm text-muted">
                        {campusName(user.campusId)}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="min-h-48 rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold">Chat</h2>
          <p className="mt-3 text-sm text-muted">
            Chat will go here. Messaging is coming soon.
          </p>
        </aside>
      </div>
    </div>
  );
}
