import { connection } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/auth";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  countUnseenRequests,
  declineFriendRequest,
  getFriendStatus,
  listFriends,
  listIncomingRequests,
  listStatuses,
  markRequestsSeen,
  sendFriendRequest,
} from "@/lib/db/friends";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const userIdSchema = z.string().min(1).max(200);

// GET ?user=<id> → { status }; ?list=incoming|friends → { users };
// ?list=statuses → { statuses }; ?unseen → { count }
export async function GET(request: Request) {
  await connection();
  const me = await currentUserId();
  if (!me) return json({ error: "Sign in to see your friends." }, 401);

  const params = new URL(request.url).searchParams;
  const user = params.get("user");
  const list = params.get("list");
  if (user !== null) {
    if (!userIdSchema.safeParse(user).success) return json({ error: "Invalid user." }, 400);
    return json({ status: await getFriendStatus(me, user) });
  }
  if (list === "incoming") return json({ users: await listIncomingRequests(me) });
  if (list === "friends") return json({ users: await listFriends(me) });
  if (list === "statuses") return json({ statuses: await listStatuses(me) });
  if (params.has("unseen")) return json({ count: await countUnseenRequests(me) });
  return json({ error: "Ask for ?user, ?list, or ?unseen." }, 400);
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["send", "accept", "decline", "cancel"]), userId: userIdSchema }),
  z.object({ action: z.literal("markSeen") }),
]);

// POST { action, userId } → { result }
export async function POST(request: Request) {
  const me = await currentUserId();
  if (!me) return json({ error: "Sign in to manage friends." }, 401);

  const body = await request.text();
  if (body.length > 1_000) return json({ error: "Request is too large." }, 413);
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  const parsed = actionSchema.safeParse(data);
  if (!parsed.success) return json({ error: "Invalid request." }, 400);

  const input = parsed.data;
  switch (input.action) {
    case "send": {
      const result = await sendFriendRequest(me, input.userId);
      return result ? json({ result }) : json({ error: "That student isn't available." }, 404);
    }
    case "accept":
      return json({ result: await acceptFriendRequest(me, input.userId) });
    case "decline":
      return json({ result: await declineFriendRequest(me, input.userId) });
    case "cancel":
      return json({ result: await cancelFriendRequest(me, input.userId) });
    case "markSeen":
      return json({ result: await markRequestsSeen(me) });
  }
}
