"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import { useFriends } from "@/components/FriendsProvider";
import { campusName } from "@/lib/campuses";
import { displayName, initials } from "@/lib/types";

type Toast = { kind: "success" | "error"; message: string } | null;

export default function IncomingRequests({
  currentInterests,
}: {
  currentInterests: string[];
}) {
  const {
    incomingRequests,
    ready,
    error: providerError,
    refreshIncoming,
    revision,
    acceptIncoming,
    declineIncoming,
  } = useFriends();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void refreshIncoming()
      .then(() => {
        if (active) setLoading(false);
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(
            cause instanceof Error
              ? cause.message
              : "Could not load friend requests.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [ready, revision, refreshIncoming]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function retryLoading() {
    setLoadError(null);
    setLoading(true);
    try {
      await refreshIncoming();
    } catch (cause) {
      setLoadError(
        cause instanceof Error
          ? cause.message
          : "Could not load friend requests.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function accept(userId: string, name: string) {
    if (busyUserId) return;
    setBusyUserId(userId);
    setToast(null);
    try {
      await acceptIncoming(userId);
      setToast({
        kind: "success",
        message: `You are now friends with ${name}`,
      });
    } catch (cause) {
      setToast({
        kind: "error",
        message:
          cause instanceof Error ? cause.message : "Could not accept request.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  async function decline(userId: string) {
    if (busyUserId) return;
    setBusyUserId(userId);
    setToast(null);
    try {
      await declineIncoming(userId);
    } catch (cause) {
      setToast({
        kind: "error",
        message:
          cause instanceof Error
            ? cause.message
            : "Could not decline request.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  if (providerError) {
    return (
      <p
        className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        role="alert"
      >
        {providerError}
      </p>
    );
  }

  if (!ready || loading) {
    return (
      <div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-label="Loading requests"
        aria-busy="true"
      >
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="min-h-48 animate-pulse rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>
    );
  }

  if (loadError) {
    return (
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
    );
  }

  return (
    <div>
      {toast && (
        <p
          className={`mb-4 text-sm ${
            toast.kind === "error" ? "text-red-700" : "text-muted"
          }`}
          role={toast.kind === "error" ? "alert" : "status"}
          aria-live={toast.kind === "error" ? "assertive" : "polite"}
        >
          {toast.message}
        </p>
      )}

      {incomingRequests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center">
          <h2 className="text-lg font-semibold">No requests yet</h2>
          <p className="mt-2 text-sm text-muted">
            When someone sends you a friend request, it will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {incomingRequests.map((user) => {
            const name = displayName(user);
            const sharedInterests = [
              ...new Set([...user.hobbies, ...user.clubs]),
            ].filter((interest) => currentInterests.includes(interest));
            const busy = busyUserId === user.id;

            return (
              <article
                key={user.id}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
              >
                <div className="flex items-center gap-4">
                  <Avatar initials={initials(user)} size="md" userId={user.id} />
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">
                      <Link
                        href={`/profile/${user.id}`}
                        className="rounded-sm hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                      >
                        {name}
                      </Link>
                    </h2>
                    <p className="text-sm text-muted">
                      {campusName(user.campusId)}
                    </p>
                  </div>
                </div>

                <div className="min-h-12">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Shared interests
                  </p>
                  <p className="mt-1 text-sm">
                    {sharedInterests.length
                      ? sharedInterests.join(" · ")
                      : "No shared interests listed"}
                  </p>
                </div>

                <div className="mt-auto flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    className="min-h-11 w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:flex-1"
                    disabled={busyUserId !== null}
                    onClick={() => void accept(user.id, name)}
                  >
                    {busy ? "Accepting..." : "Accept"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:flex-1"
                    disabled={busyUserId !== null}
                    onClick={() => void decline(user.id)}
                  >
                    {busy ? "Working..." : "Decline"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
