import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import MyWeek from "@/components/schedule/MyWeek";
import { currentUserId } from "@/lib/auth";

export const metadata: Metadata = { title: "My week · CUNY Buddies" };

// Reads the signed-in user, so it renders per request, not at build time.
async function SignedInWeek() {
  await connection();
  return <MyWeek owner={await currentUserId()} />;
}

export default function MyWeekPage() {
  return (
    <Suspense fallback={<div className="min-h-96 animate-pulse rounded-2xl bg-surface" aria-label="Loading your week" />}>
      <SignedInWeek />
    </Suspense>
  );
}
