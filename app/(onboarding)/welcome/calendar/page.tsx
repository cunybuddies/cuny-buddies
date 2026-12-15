import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import OnboardingSchedule from "@/components/schedule/OnboardingSchedule";
import { requireProfile } from "@/lib/current-user";

export const metadata: Metadata = { title: "Your schedule · CUNY Buddies" };

async function SignedInSchedule() {
  await connection();
  // The profile is saved at the socials step; without it, onboarding restarts.
  const user = await requireProfile();
  return <OnboardingSchedule owner={user.id} />;
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-bg" aria-busy="true" />}>
      <SignedInSchedule />
    </Suspense>
  );
}
