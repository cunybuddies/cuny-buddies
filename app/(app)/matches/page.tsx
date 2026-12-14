import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Avatar from "@/components/Avatar";
import FriendsDevPanel from "@/components/FriendsDevPanel";
import IncomingRequests from "@/components/IncomingRequests";
import MatchFriendStatus from "@/components/MatchFriendStatus";
import UnseenRequestsBadge from "@/components/UnseenRequestsBadge";
import { connection } from "next/server";
import { campusName } from "@/lib/campuses";
import { requireProfile } from "@/lib/current-user";
import { getSchedules } from "@/lib/db/schedules";
import { listUsersByCampus } from "@/lib/db/users";
import { matchStudents, todayInNewYork } from "@/lib/matching";
import { displayName, initials } from "@/lib/types";

export const metadata: Metadata = { title: "Matches · CUNY Buddies" };

// "Free together 3h 15m this week · 1 shared class"
function shareSummary(freeMinutes: number, classes: number): string {
  const h = Math.floor(freeMinutes / 60);
  const m = freeMinutes % 60;
  const free = freeMinutes
    ? `Free together ${[h && `${h}h`, m && `${m}m`].filter(Boolean).join(" ")} this week`
    : "No shared free time this week";
  return classes ? `${free} · ${classes} shared class${classes > 1 ? "es" : ""}` : free;
}

async function MatchesContent({
  searchParams,
}: {
  searchParams: PageProps<"/matches">["searchParams"];
}) {
  await connection();
  const { tab } = await searchParams;
  const showingRequests = tab === "requests";
  const currentUser = await requireProfile();
  const others = await listUsersByCampus(currentUser.campusId, currentUser.id);
  const schedules = await getSchedules([currentUser.id, ...others.map((u) => u.id)]);
  const matches = matchStudents(
    { user: currentUser, schedule: schedules.get(currentUser.id) ?? null },
    others.map((user) => ({ user, schedule: schedules.get(user.id) ?? null })),
    todayInNewYork(),
  );
  const currentInterests = [...currentUser.hobbies, ...currentUser.clubs];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">
        {showingRequests ? "Requests" : "Matches"}
      </h1>
      <p className="mt-1 text-muted">
        {showingRequests
          ? "Review friend requests from other CUNY students."
          : `Students at ${campusName(currentUser.campusId)} who share your classes and your breaks.`}
      </p>

      <nav
        className="mt-6 inline-flex rounded-xl border border-border bg-surface p-1"
        aria-label="Matches and requests"
      >
        <Link
          href="/matches"
          aria-current={!showingRequests ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
            !showingRequests
              ? "bg-brand text-white"
              : "text-muted hover:text-foreground"
          }`}
        >
          Matches
        </Link>
        <Link
          href="/matches?tab=requests"
          aria-current={showingRequests ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
            showingRequests
              ? "bg-brand text-white"
              : "text-muted hover:text-foreground"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            Requests
            <UnseenRequestsBadge />
          </span>
        </Link>
      </nav>

      {showingRequests ? (
        <section
          id="requests-panel"
          className="mt-6"
        >
          <IncomingRequests currentInterests={currentInterests} />
          <FriendsDevPanel />
        </section>
      ) : (
        <section
          id="matches-panel"
          className="mt-6"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {matches.length === 0 && (
              <p className="rounded-2xl border border-border bg-surface p-6 text-muted sm:col-span-2 lg:col-span-3">
                No other students at {campusName(currentUser.campusId)} have finished their profile yet.
                Invite classmates to join, and they&apos;ll show up here.
              </p>
            )}
            {matches.map(({ user, matchPercent, sharedFreeMinutes, sharedClasses }) => (
              <Link
                key={user.id}
                href={`/profile/${user.id}`}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <div className="flex items-center gap-4">
                  <Avatar initials={initials(user)} size="md" />
                  <div>
                    <p className="font-semibold">{displayName(user)}</p>
                    <p className="text-sm text-muted">
                      {campusName(user.campusId)} · {user.year}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0 break-words text-sm text-muted">
                    {user.majors.join(" & ")}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <MatchFriendStatus userId={user.id} />
                    <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-soft-fg">
                      {matchPercent}% match
                    </span>
                  </div>
                </div>
                <p className="text-sm text-muted">{shareSummary(sharedFreeMinutes, sharedClasses.length)}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function MatchesPage({
  searchParams,
}: PageProps<"/matches">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl" aria-label="Loading matches">
          <div className="h-8 w-40 animate-pulse rounded bg-surface" />
          <div className="mt-6 h-12 w-56 animate-pulse rounded-xl bg-surface" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="min-h-48 animate-pulse rounded-2xl border border-border bg-surface"
              />
            ))}
          </div>
        </div>
      }
    >
      <MatchesContent searchParams={searchParams} />
    </Suspense>
  );
}
