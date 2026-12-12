import type { Metadata } from "next";
import Button from "@/components/Button";

export const metadata: Metadata = { title: "Profile not found · CUNY Buddies" };

// Shown when /profile/[id] calls notFound(): a wrong link, or a student who
// deleted their account. Keeps the app's sidebar and points back to matches.
export default function ProfileNotFound() {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-10 text-center">
      <h1 className="text-2xl font-bold">Profile not found</h1>
      <p className="mt-2 text-muted">
        This student&apos;s profile doesn&apos;t exist or is no longer
        available.
      </p>
      <Button href="/matches" className="mt-6">
        Back to matches
      </Button>
    </div>
  );
}