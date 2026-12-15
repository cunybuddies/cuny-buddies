import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import FriendsPageContent from "@/components/FriendsPageContent";
import { chatHref } from "@/lib/chat/model";

export const metadata: Metadata = { title: "Friends · CUNY Buddies" };

async function FriendsContent({ searchParams }: { searchParams: PageProps<"/friends">["searchParams"] }) {
  const { chat } = await searchParams;
  if (typeof chat === "string" && chat) redirect(chatHref(chat));
  return <FriendsPageContent />;
}

export default function FriendsPage({ searchParams }: PageProps<"/friends">) {
  return (
    <Suspense fallback={<p role="status" className="text-muted">Loading friends…</p>}>
      <FriendsContent searchParams={searchParams} />
    </Suspense>
  );
}
