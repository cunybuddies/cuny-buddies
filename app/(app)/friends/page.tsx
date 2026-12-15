import type { Metadata } from "next";
import { Suspense } from "react";
import FriendsPageContent from "@/components/FriendsPageContent";
import FriendsChatProvider from "@/components/chat/FriendsChatProvider";

export const metadata: Metadata = { title: "Friends · CUNY Buddies" };

export default function FriendsPage() {
  return (
    <FriendsChatProvider>
      <Suspense fallback={<p role="status" className="text-muted">Loading friends…</p>}>
        <FriendsPageContent />
      </Suspense>
    </FriendsChatProvider>
  );
}
