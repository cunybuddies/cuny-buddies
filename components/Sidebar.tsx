"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { logout } from "@/app/actions/auth";
import { useUnreadChat } from "@/components/chat/ChatProvider";
import UnseenRequestsBadge from "@/components/UnseenRequestsBadge";
import { clearSchedule } from "@/lib/schedule/storage";

const nav: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: "/my-week",
    label: "My week",
    icon: (
      <path d="M8 2v3M16 2v3M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
    ),
  },
  {
    href: "/matches",
    label: "Matches",
    icon: (
      <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4M8 11h6m-3-3v6" />
    ),
  },
  {
    href: "/friends",
    label: "Friends",
    icon: (
      <path d="M16 11a4 4 0 1 0-4-4m8 14v-2a4 4 0 0 0-3-3.87M4 21v-2a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v2M9 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    ),
  },
  {
    href: "/chat",
    label: "Chat",
    icon: (
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" />
    ),
  },
  {
    href: "/me",
    label: "My profile",
    icon: (
      <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    ),
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const unreadCount = useUnreadChat()?.reduce((sum, thread) => sum + thread.count, 0) ?? 0;

  return (
    <aside className="grid w-full shrink-0 grid-cols-2 gap-1 border-b border-border bg-bg px-4 pb-2 pt-1 sm:grid-cols-3 md:flex md:w-60 md:flex-col md:gap-2 md:border-b-0 md:border-r md:p-4">
      <Link href="/matches" className="col-span-full flex items-center gap-2 px-2 py-2 md:mb-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-xs font-bold text-background">
          CB
        </span>
        <span className="text-base font-bold">CUNY Buddies</span>
      </Link>

      {nav.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted hover:bg-surface hover:text-foreground"
            } focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5 shrink-0"
              aria-hidden="true"
            >
              {item.icon}
            </svg>
            <span className="flex-1">{item.label}</span>
            {item.href === "/matches" && <UnseenRequestsBadge />}
            {item.href === "/chat" && unreadCount > 0 && (
              <>
                <span aria-hidden="true" className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-xs font-bold leading-none text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
                <span className="sr-only">{unreadCount} unread {unreadCount === 1 ? "message" : "messages"}</span>
              </>
            )}
          </Link>
        );
      })}

      <form action={logout} onSubmit={clearSchedule} className="md:mt-auto">
        <button
          type="submit"
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-foreground"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M10 17l5-5-5-5M15 12H3m9-9h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
          </svg>
          Log out
        </button>
      </form>
    </aside>
  );
}
