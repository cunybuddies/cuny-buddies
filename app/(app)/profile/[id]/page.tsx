import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import FriendButton from "@/components/FriendButton";
import ProfileHeader from "@/components/ProfileHeader";
import Tag from "@/components/Tag";
import { requireProfile } from "@/lib/current-user";
import { getSchedules } from "@/lib/db/schedules";
import { getUser } from "@/lib/db/users";
import { matchStudent, todayInNewYork } from "@/lib/matching";
import { displayName } from "@/lib/types";

// Profiles are read at request time, so the title doesn't name the student.
export const metadata: Metadata = { title: "Student profile · CUNY Buddies" };

async function ProfileContent({
  params,
}: {
  params: PageProps<"/profile/[id]">["params"];
}) {
  await connection();
  const { id } = await params;
  const me = await requireProfile();
  if (id === me.id) redirect("/me");
  const user = await getUser(id);
  if (!user) notFound();
  const schedules = await getSchedules([me.id, user.id]);
  const match = matchStudent(
    { user: me, schedule: schedules.get(me.id) ?? null },
    { user, schedule: schedules.get(user.id) ?? null },
    todayInNewYork(),
  );
  const sharedHobbies = new Set(match.sharedHobbies);

  return (
    <>
      <ProfileHeader
        user={user}
        matchPercent={match.matchPercent}
        friendAction={
          <FriendButton
            profileUserId={user.id}
            profileName={displayName(user)}
          />
        }
      />

      {/* Hobbies & clubs */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-muted">Hobbies</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {user.hobbies.map((h) => (
              <Tag key={h} variant={sharedHobbies.has(h) ? "active" : "soft"}>
                {sharedHobbies.has(h) ? `${h} · shared` : h}
              </Tag>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-muted">Clubs</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {user.clubs.map((c) => (
              <Tag key={c} variant="soft">
                {c}
              </Tag>
            ))}
          </div>
        </div>
      </section>

      {match && (
        <>
          {/* You share */}
          <section className="rounded-2xl bg-brand p-6 text-white">
            <h2 className="text-lg font-bold">You share</h2>
            {match.sharedClasses.length === 0 && (
              <p className="mt-2 text-sm text-white/80">
                No classes in common this week
                {match.sharedHobbies.length ? `, but you both like ${match.sharedHobbies.join(", ")}` : ""}.
              </p>
            )}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {match.sharedClasses.map((c) => (
                <div key={c.name} className="rounded-xl bg-white/15 p-4">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-white/80">{c.meets}</p>
                </div>
              ))}
            </div>

            <h3 className="mt-6 text-sm font-semibold text-white/80">
              Free at the same time
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {match.freeSlots.map((slot) => {
                const free = slot.time !== null;
                return (
                  <div
                    key={slot.day}
                    className={`rounded-xl p-3 text-center ${
                      free
                        ? "border-2 border-white bg-white text-foreground"
                        : "bg-white/15 text-white/70"
                    }`}
                  >
                    <p className="text-sm font-semibold">{slot.day}</p>
                    <p className="text-xs">{slot.time ?? "—"}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Idea */}
          <section className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-muted">Idea</h2>
            <p className="mt-2">{match.idea}</p>
          </section>
        </>
      )}

      {/* Locked */}
      <section className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-6 text-muted">
        <span aria-hidden>🔒</span>
        <p className="text-sm">
          Full schedule, socials and chat unlock once you&apos;re friends.
        </p>
      </section>
    </>
  );
}

export default function ProfilePage({
  params,
}: PageProps<"/profile/[id]">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Link
        href="/matches"
        className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-foreground"
      >
        <span aria-hidden>&lsaquo;</span> Back to matches
      </Link>
      <Suspense
        fallback={
          <div
            className="min-h-48 animate-pulse rounded-2xl bg-surface"
            aria-label="Loading profile"
          />
        }
      >
        <ProfileContent params={params} />
      </Suspense>
    </div>
  );
}
