import type { Metadata } from "next";
import FriendsPageContent from "@/components/FriendsPageContent";

export const metadata: Metadata = { title: "Friends · CUNY Buddies" };

export default function FriendsPage() {
  return <FriendsPageContent />;
}
