import type { Metadata } from "next";
import MyWeek from "@/components/schedule/MyWeek";
import { currentUserId } from "@/lib/auth";

export const metadata: Metadata = { title: "My week · CUNY Buddies" };

export default async function MyWeekPage() {
  return <MyWeek owner={await currentUserId()} />;
}
