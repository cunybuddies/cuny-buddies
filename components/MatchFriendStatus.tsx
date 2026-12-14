"use client";

import { useEffect, useState } from "react";
import { useFriends } from "@/components/FriendsProvider";

export default function MatchFriendStatus({ userId }: { userId: string }) {
  const { statuses, ready, refreshStatus } = useFriends();
  const [error, setError] = useState(false);
  const status = statuses[userId];

  useEffect(() => {
    if (!ready || status !== undefined) return;
    let active = true;
    void refreshStatus(userId).catch(() => {
      if (active) setError(true);
    });
    return () => {
      active = false;
    };
  }, [ready, status, userId, refreshStatus]);

  if (status === "friends") {
    return (
      <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-soft-fg">
        Friends
      </span>
    );
  }
  if (error) {
    return (
      <span className="text-xs text-muted" role="status">
        Status unavailable
      </span>
    );
  }
  return null;
}
