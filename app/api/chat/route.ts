import { connection } from "next/server";
import { currentUserId } from "@/lib/auth";
import { chatJson } from "@/lib/chat/route-response";
import { listRecentChatFriends } from "@/lib/db/messages";

export async function GET() {
  await connection();
  const me = await currentUserId();
  if (!me) return chatJson({ error: "Sign in to use chat." }, 401);
  return chatJson({ friendIds: await listRecentChatFriends(me) });
}
