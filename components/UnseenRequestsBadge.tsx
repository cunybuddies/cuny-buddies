"use client";

import { useFriends } from "@/components/FriendsProvider";

export default function UnseenRequestsBadge() {
  const { unseenCount } = useFriends();
  if (unseenCount === 0) return null;

  const label = `${unseenCount} new request${unseenCount === 1 ? "" : "s"}`;
  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label}
      className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-xs font-bold leading-none text-white"
    >
      {unseenCount > 9 ? "9+" : unseenCount}
    </span>
  );
}
