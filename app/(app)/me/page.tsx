import type { Metadata } from "next";
import ProfileEditor from "@/components/ProfileEditor";
import { currentUserId } from "@/lib/auth";

export const metadata: Metadata = { title: "My profile · CUNY Buddies" };

export default async function MePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <ProfileEditor userId={await currentUserId()} />
    </div>
  );
}
