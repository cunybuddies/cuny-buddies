import "server-only";

import { MongoServerError, ObjectId, type Filter } from "mongodb";
import type { ChatMessage, ChatPage, UnreadThread } from "@/lib/chat/model";
import { getDb } from "@/lib/db/client";
import { listStatuses, pairId } from "@/lib/db/friends";
import { COLLECTIONS } from "@/lib/db/schema";
import { getUsers } from "@/lib/db/users";
import { displayName } from "@/lib/types";

type MessageDoc = {
  _id: ObjectId;
  friendshipId: string;
  senderId: string;
  recipientId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
  retryKey: string;
};

const PAGE_SIZE = 50;

function messages() {
  return getDb().collection<MessageDoc>(COLLECTIONS.messages);
}

function toMessage(doc: MessageDoc): ChatMessage {
  return {
    id: doc._id.toHexString(),
    senderId: doc.senderId,
    text: doc.text,
    createdAt: doc.createdAt.toISOString(),
  };
}

function findCursor(friendshipId: string, id: string) {
  return messages().findOne({ friendshipId, _id: new ObjectId(id) });
}

export async function getMessage(me: string, friendId: string, id: string) {
  const doc = await findCursor(pairId(me, friendId), id);
  return doc ? toMessage(doc) : null;
}

export async function listMessages(me: string, friendId: string, before: string | null): Promise<ChatPage | null> {
  const friendshipId = pairId(me, friendId);
  const filter: Filter<MessageDoc> = { friendshipId };
  if (before) {
    const cursor = await findCursor(friendshipId, before);
    if (!cursor) return null;
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ];
  }
  const docs = await messages().find(filter).sort({ createdAt: -1, _id: -1 }).limit(PAGE_SIZE + 1).toArray();
  const page = docs.slice(0, PAGE_SIZE).reverse().map(toMessage);
  return { messages: page, nextBefore: docs.length > PAGE_SIZE ? page[0].id : null };
}

export async function sendMessage(me: string, friendId: string, text: string, retryKey: string) {
  const doc: MessageDoc = {
    _id: new ObjectId(),
    friendshipId: pairId(me, friendId),
    senderId: me,
    recipientId: friendId,
    text,
    createdAt: new Date(),
    readAt: null,
    retryKey,
  };
  try {
    await messages().insertOne(doc);
    return { message: toMessage(doc), created: true };
  } catch (error) {
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    const previous = await messages().findOne({ senderId: me, retryKey });
    if (!previous) throw error;
    if (previous.recipientId !== friendId || previous.text !== text) return null;
    return { message: toMessage(previous), created: false };
  }
}

export async function markMessagesRead(me: string, friendId: string, through: string) {
  const friendshipId = pairId(me, friendId);
  const cursor = await findCursor(friendshipId, through);
  if (!cursor) return false;
  await messages().updateMany(
    {
      friendshipId,
      senderId: friendId,
      recipientId: me,
      readAt: null,
      $or: [
        { createdAt: { $lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, _id: { $lte: cursor._id } },
      ],
    },
    { $set: { readAt: new Date() } },
  );
  return true;
}

export async function listRecentChatFriends(me: string): Promise<string[]> {
  const statuses = await listStatuses(me);
  const friendsByPair = new Map(Object.keys(statuses)
    .filter((friendId) => statuses[friendId] === "friends")
    .map((friendId) => [pairId(me, friendId), friendId]));
  if (friendsByPair.size === 0) return [];

  const threads = await messages().aggregate<{ _id: string }>([
    { $match: { friendshipId: { $in: [...friendsByPair.keys()] } } },
    { $sort: { friendshipId: 1, createdAt: -1, _id: -1 } },
    { $group: {
      _id: "$friendshipId",
      latest: { $first: "$_id" },
      createdAt: { $first: "$createdAt" },
    } },
    { $sort: { createdAt: -1, latest: -1 } },
  ]).toArray();
  return threads.map(({ _id }) => friendsByPair.get(_id)!);
}

export async function listUnreadThreads(me: string): Promise<UnreadThread[]> {
  const [threads, statuses] = await Promise.all([
    messages().aggregate<{ _id: string; count: number; latest: ObjectId; createdAt: Date }>([
      { $match: { recipientId: me, readAt: null } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $group: {
        _id: "$senderId",
        count: { $sum: 1 },
        latest: { $first: "$_id" },
        createdAt: { $first: "$createdAt" },
      } },
      { $sort: { createdAt: -1, latest: -1 } },
    ]).toArray(),
    listStatuses(me),
  ]);
  const friends = threads.filter((thread) => statuses[thread._id] === "friends");
  const users = await getUsers(friends.map((thread) => thread._id));
  const names = new Map(users.map((user) => [user.id, displayName(user)]));
  return friends.map((thread) => ({
    friendId: thread._id,
    count: thread.count,
    latestMessageId: thread.latest.toHexString(),
    senderName: names.get(thread._id) ?? null,
  }));
}
