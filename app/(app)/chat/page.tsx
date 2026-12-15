import type { Metadata } from "next";
import { Suspense } from "react";
import ChatPageContent from "@/components/chat/ChatPageContent";

export const metadata: Metadata = { title: "Chat · CUNY Buddies" };

export default function ChatPage() {
  return (
    <Suspense fallback={<p role="status" className="text-muted">Loading chat…</p>}>
      <ChatPageContent />
    </Suspense>
  );
}
