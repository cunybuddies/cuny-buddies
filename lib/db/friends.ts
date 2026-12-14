import "server-only";

import { MongoServerError } from "mongodb";
import { getDb } from "@/lib/db/client";
import { COLLECTIONS } from "@/lib/db/schema";
import { getUser, getUsers } from "@/lib/db/users";
import type { ConnectionStatus } from "@/lib/friends/service";
import type { User } from "@/lib/types";

type FriendshipDoc = {
  _id: string;
  from: string;
  to: string;
  status: "pending" | "accepted";
  seen: boolean;
  createdAt: Date;
  updatedAt: Date;
};

function friendships() {
  return getDb().collection<FriendshipDoc>(COLLECTIONS.friendships);
}

// Same id whichever side asks, so a pair has at most one document.
export const pairId = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// What another student may see in the browser: the last name cut to its
// initial when they chose that, gender only when they show it, and no age.
// (Pages render profiles on the server; this API sends JSON to the browser.)
export function publicView(user: User): User {
  const { gender, ...rest } = user;
  return {
    ...rest,
    lastName: user.showLastInitialOnly ? user.lastName.charAt(0) : user.lastName,
    age: 0,
    ...(user.showGender ? { gender } : {}),
  } as User;
}

function statusOf(doc: FriendshipDoc | null, me: string): ConnectionStatus {
  if (!doc) return "none";
  if (doc.status === "accepted") return "friends";
  return doc.from === me ? "sent" : "received";
}

export async function getFriendStatus(me: string, other: string): Promise<ConnectionStatus> {
  return statusOf(await friendships().findOne({ _id: pairId(me, other) }), me);
}

// Sends a request, or accepts theirs if they already asked. Null when the
// other student doesn't exist or hasn't finished their profile.
export async function sendFriendRequest(me: string, other: string): Promise<"sent" | "friends" | null> {
  // Both need a finished profile, or the recipient would count a request
  // they can't see or answer.
  if (me === other) return null;
  const [sender, recipient] = await Promise.all([getUser(me), getUser(other)]);
  if (!sender || !recipient) return null;
  const _id = pairId(me, other);
  const now = new Date();

  // Crossed requests: theirs is waiting, so this accepts it.
  const crossed = await friendships().updateOne(
    { _id, from: other, status: "pending" },
    { $set: { status: "accepted", updatedAt: now } },
  );
  if (crossed.modifiedCount) return "friends";

  try {
    await friendships().updateOne(
      { _id },
      { $setOnInsert: { from: me, to: other, status: "pending", seen: false, createdAt: now, updatedAt: now } },
      { upsert: true },
    );
  } catch (error) {
    // Both sent at the same moment: the other insert won; read what it left.
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
  }
  const status = await getFriendStatus(me, other);
  if (status === "received") return sendFriendRequest(me, other);
  return status === "friends" ? "friends" : "sent";
}

export async function acceptFriendRequest(me: string, other: string): Promise<boolean> {
  const result = await friendships().updateOne(
    { _id: pairId(me, other), to: me, status: "pending" },
    { $set: { status: "accepted", updatedAt: new Date() } },
  );
  return result.modifiedCount === 1;
}

export async function declineFriendRequest(me: string, other: string): Promise<boolean> {
  const result = await friendships().deleteOne({ _id: pairId(me, other), to: me, status: "pending" });
  return result.deletedCount === 1;
}

export async function cancelFriendRequest(me: string, other: string): Promise<boolean> {
  const result = await friendships().deleteOne({ _id: pairId(me, other), from: me, status: "pending" });
  return result.deletedCount === 1;
}

// Students who sent me a request, newest first.
export async function listIncomingRequests(me: string): Promise<User[]> {
  const docs = await friendships().find({ to: me, status: "pending" }).sort({ createdAt: -1 }).toArray();
  return (await getUsers(docs.map((d) => d.from))).map(publicView);
}

// My friends, most recently connected first.
export async function listFriends(me: string): Promise<User[]> {
  const docs = await friendships()
    .find({ status: "accepted", $or: [{ from: me }, { to: me }] })
    .sort({ updatedAt: -1 })
    .toArray();
  return (await getUsers(docs.map((d) => (d.from === me ? d.to : d.from)))).map(publicView);
}

// Every student I have a request or friendship with, by status, for one
// batched lookup instead of one request per card. Anyone missing is "none".
export async function listStatuses(me: string): Promise<Record<string, ConnectionStatus>> {
  const docs = await friendships().find({ $or: [{ from: me }, { to: me }] }).toArray();
  return Object.fromEntries(docs.map((d) => [d.from === me ? d.to : d.from, statusOf(d, me)]));
}

// Counts only requests the recipient can see (from finished profiles).
export async function countUnseenRequests(me: string): Promise<number> {
  const docs = await friendships().find({ to: me, status: "pending", seen: false }, { projection: { from: 1 } }).toArray();
  return (await getUsers(docs.map((d) => d.from))).length;
}

export async function markRequestsSeen(me: string): Promise<number> {
  const result = await friendships().updateMany({ to: me, status: "pending", seen: false }, { $set: { seen: true } });
  return result.modifiedCount;
}
