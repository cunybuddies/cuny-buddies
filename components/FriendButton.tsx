"use client";

import { useEffect, useState } from "react";
import Button from "@/components/Button";
import { useFriends } from "@/components/FriendsProvider";
import { chatHref } from "@/lib/chat/model";

type Toast = { kind: "success" | "error"; message: string } | null;

export default function FriendButton({
  profileUserId,
  profileName,
}: {
  profileUserId: string;
  profileName: string;
}) {
  const {
    service,
    currentUserId,
    statuses,
    ready,
    error: providerError,
    refreshStatus,
    setStatus,
  } = useFriends();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const isOwnProfile = currentUserId === profileUserId;
  const status = statuses[profileUserId];

  useEffect(() => {
    if (!ready || isOwnProfile || status !== undefined) return;
    let active = true;
    void refreshStatus(profileUserId).catch((error: unknown) => {
      if (active) {
        setToast({
          kind: "error",
          message:
            error instanceof Error ? error.message : "Could not load status.",
        });
      }
    });
    return () => {
      active = false;
    };
  }, [ready, isOwnProfile, status, profileUserId, refreshStatus]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (isOwnProfile) return null;

  async function send() {
    if (busy || !ready || !status) return;
    const previousStatus = status;
    setStatus(profileUserId, "sent");
    setBusy(true);
    setToast(null);

    try {
      const nextStatus = await service.send(profileUserId);
      setStatus(profileUserId, nextStatus);
      setToast({
        kind: "success",
        message:
          nextStatus === "friends"
            ? `You are now friends with ${profileName}`
            : `Request sent to ${profileName}`,
      });
    } catch (error) {
      setStatus(profileUserId, previousStatus);
      setToast({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not send request.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    if (busy || !ready || status !== "received") return;
    setBusy(true);
    setToast(null);

    try {
      const accepted = await service.accept(profileUserId);
      if (!accepted) {
        throw new Error("This friend request is no longer available.");
      }
      setStatus(profileUserId, "friends");
      setToast({
        kind: "success",
        message: `You are now friends with ${profileName}`,
      });
    } catch (error) {
      setToast({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not accept request.",
      });
    } finally {
      setBusy(false);
    }
  }

  const action = !ready || status === undefined ? (
    <Button type="button" className="min-h-11" disabled>
      Loading...
    </Button>
  ) : status === "none" ? (
    <Button
      type="button"
      className="min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      disabled={busy}
      onClick={send}
    >
      Add friend
    </Button>
  ) : status === "sent" ? (
    <Button
      type="button"
      className="min-h-11"
      disabled
      aria-label="Request sent"
    >
      Request sent
    </Button>
  ) : status === "received" ? (
    <Button
      type="button"
      className="min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      disabled={busy}
      onClick={accept}
    >
      Accept
    </Button>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <span className="inline-flex min-h-11 items-center px-5 text-sm font-semibold">Friends</span>
      <Button href={chatHref(profileUserId)} variant="outline" className="min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        Message
      </Button>
    </div>
  );

  return (
    <div>
      {action}
      {(toast || providerError) && (
        <p
          className={`mt-2 text-sm ${
            toast?.kind === "error" || providerError
              ? "text-red-700"
              : "text-muted"
          }`}
          role={toast?.kind === "error" || providerError ? "alert" : "status"}
          aria-live={
            toast?.kind === "error" || providerError ? "assertive" : "polite"
          }
        >
          {toast?.message ?? providerError}
        </p>
      )}
    </div>
  );
}
