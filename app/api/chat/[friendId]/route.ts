import { connection } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/auth";
import { CHAT_MESSAGE_LIMIT } from "@/lib/chat/model";
import { chatJson, parseChatBody } from "@/lib/chat/route-response";
import { getFriendStatus } from "@/lib/db/friends";
import { getMessage, listMessages, markMessagesRead, sendMessage } from "@/lib/db/messages";
import { getSchedules } from "@/lib/db/schedules";
import { getUsers } from "@/lib/db/users";
import { matchStudent, todayInNewYork } from "@/lib/matching";

type Context = RouteContext<"/api/chat/[friendId]">;

const friendIdSchema = z.string().min(1).max(200).regex(/^[\w-]+$/);
const messageIdSchema = z.string().regex(/^[0-9a-f]{24}$/);
const sendSchema = z.strictObject({
  text: z.string().trim().min(1).max(CHAT_MESSAGE_LIMIT),
  retryKey: z.uuid(),
});
const readSchema = z.strictObject({ through: messageIdSchema });

async function authorize({ params }: Context) {
  const me = await currentUserId();
  if (!me) return chatJson({ error: "Sign in to use chat." }, 401);
  const { friendId } = await params;
  if (!friendIdSchema.safeParse(friendId).success) return chatJson({ error: "Invalid friend ID." }, 400);
  if (friendId === me || (await getFriendStatus(me, friendId)) !== "friends") {
    return chatJson({ error: "You can only chat with friends." }, 403);
  }
  return { me, friendId };
}

async function getSuggestions(me: string, friendId: string) {
  const ids = [me, friendId];
  const [[sender, friend], schedules] = await Promise.all([getUsers(ids), getSchedules(ids)]);
  if (!sender || !friend) return [];
  return matchStudent(
    { user: sender, schedule: schedules.get(me) ?? null },
    { user: friend, schedule: schedules.get(friendId) ?? null },
    todayInNewYork(),
  ).ideas;
}

export async function GET(request: Request, context: Context) {
  await connection();
  const user = await authorize(context);
  if (user instanceof Response) return user;
  const params = new URL(request.url).searchParams;
  const messageId = params.get("message");
  if (messageId !== null) {
    if (!messageIdSchema.safeParse(messageId).success) return chatJson({ error: "Invalid message ID." }, 400);
    const message = await getMessage(user.me, user.friendId, messageId);
    return message ? chatJson({ message }) : chatJson({ error: "Message is unavailable." }, 404);
  }
  const before = params.get("before");
  if (params.get("suggestion") === "1" && before === null) {
    return chatJson({ suggestions: await getSuggestions(user.me, user.friendId) });
  }
  if (before !== null && !messageIdSchema.safeParse(before).success) {
    return chatJson({ error: "Invalid message cursor." }, 400);
  }
  const page = await listMessages(user.me, user.friendId, before);
  return page ? chatJson(page) : chatJson({ error: "Message cursor is unavailable." }, 400);
}

export async function POST(request: Request, context: Context) {
  const user = await authorize(context);
  if (user instanceof Response) return user;
  const input = await parseChatBody(request, sendSchema);
  if (input instanceof Response) return input;
  const result = await sendMessage(user.me, user.friendId, input.text, input.retryKey);
  if (!result) return chatJson({ error: "This send ID was already used for another message." }, 409);
  return chatJson({ message: result.message }, result.created ? 201 : 200);
}

export async function PATCH(request: Request, context: Context) {
  const user = await authorize(context);
  if (user instanceof Response) return user;
  const input = await parseChatBody(request, readSchema);
  if (input instanceof Response) return input;
  const read = await markMessagesRead(user.me, user.friendId, input.through);
  return read ? chatJson({ read }) : chatJson({ error: "Message cursor is unavailable." }, 400);
}
