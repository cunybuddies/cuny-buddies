import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import ProfileEditor from "@/components/ProfileEditor";
import { requireProfile } from "@/lib/current-user";

export const metadata: Metadata = { title: "My profile · CUNY Buddies" };

async function MyProfile() {
  await connection();
  const user = await requireProfile();
  return <ProfileEditor initial={user} />;
}

export default function MePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense fallback={<div className="min-h-96 animate-pulse rounded-2xl bg-surface" aria-label="Loading profile" />}>
        <MyProfile />
      </Suspense>
    </div>
  );
}
