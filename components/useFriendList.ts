"use client";

import { useEffect, useState } from "react";
import { useFriends } from "@/components/FriendsProvider";

export function useFriendList() {
  const { currentUserId, friends, ready, error: providerError, refreshFriends, revision } = useFriends();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void refreshFriends()
      .then(() => {
        if (active) setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : "Could not load friends.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [ready, revision, refreshFriends]);

  async function retry() {
    setLoadError(null);
    setLoading(true);
    try {
      await refreshFriends();
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "Could not load friends.");
    } finally {
      setLoading(false);
    }
  }

  return { currentUserId, friends, loading: !ready || loading, error: providerError ?? loadError, retry: providerError ? undefined : retry };
}
