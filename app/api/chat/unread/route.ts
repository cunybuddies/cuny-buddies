import { connection } from "next/server";
import { currentUserId } from "@/lib/auth";
import { chatJson } from "@/lib/chat/route-response";
import { listUnreadThreads } from "@/lib/db/messages";

export async function GET() {
  await connection();
  const me = await currentUserId();
  if (!me) return chatJson({ error: "Sign in to use chat." }, 401);
  const threads = await listUnreadThreads(me);
  return chatJson({ friendIds: threads.map(({ friendId }) => friendId), threads });
}
