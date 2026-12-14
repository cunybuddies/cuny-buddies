import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import OnboardingSchedule from "@/components/schedule/OnboardingSchedule";
import { currentUserId } from "@/lib/auth";

export const metadata: Metadata = { title: "Your schedule · CUNY Buddies" };

async function SignedInSchedule() {
  await connection();
  return <OnboardingSchedule owner={await currentUserId()} />;
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-bg" aria-busy="true" />}>
      <SignedInSchedule />
    </Suspense>
  );
}
