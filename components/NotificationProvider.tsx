"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type Notification = {
  id: string;
  group?: string;
  title: string;
  action?: { href: string; label: string };
};

const NotificationContext = createContext<((notification: Notification) => void) | null>(null);

function Toast({ notification, dismiss }: {
  notification: Notification;
  dismiss(id: string): void;
}) {
  const { id, title, action } = notification;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (hovered || focused) return;
    const timer = window.setTimeout(() => dismiss(id), 12_000);
    return () => window.clearTimeout(timer);
  }, [id, dismiss, hovered, focused]);

  return (
    <div
      className="pointer-events-auto flex rounded-2xl border border-border bg-surface p-2 shadow-lg"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      {action ? (
        <Link
          href={action.href}
          onNavigate={() => dismiss(id)}
          className="min-w-0 flex-1 rounded-xl px-3 py-2 hover:bg-bg focus-visible:outline-2 focus-visible:outline-brand"
        >
          <p className="text-sm font-semibold wrap-anywhere">{title}</p>
          <p className="mt-1 text-sm font-medium text-brand-hover">{action.label}</p>
        </Link>
      ) : (
        <p className="min-w-0 flex-1 px-3 py-2 text-sm font-semibold wrap-anywhere">{title}</p>
      )}
      <button
        type="button"
        aria-label={`Dismiss ${title}`}
        onClick={() => dismiss(id)}
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-bg hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}

export default function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const notify = useCallback((notification: Notification) => {
    setNotifications((current) => [
      ...current.filter((item) => item.id !== notification.id && (!notification.group || item.group !== notification.group)),
      notification,
    ].slice(-3));
  }, []);
  const dismiss = useCallback((id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id));
  }, []);

  return (
    <NotificationContext.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 grid gap-2 sm:left-auto sm:w-80"
      >
        {notifications.map((notification) => (
          <Toast key={notification.id} notification={notification} dismiss={dismiss} />
        ))}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotify() {
  const notify = useContext(NotificationContext);
  if (!notify) throw new Error("useNotify must be used inside NotificationProvider.");
  return notify;
}
