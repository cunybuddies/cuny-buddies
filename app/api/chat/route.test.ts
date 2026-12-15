import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";
import { ObjectId, type MongoClient } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { pairId } from "@/lib/db/friends";
import { COLLECTIONS, ensureSchema } from "@/lib/db/schema";
import { saveUser, upsertUserAccount } from "@/lib/db/users";
import type { ChatPage } from "@/lib/chat/model";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({ currentUserId: async () => auth.userId }));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { GET, POST, PATCH } = await import("@/app/api/chat/[friendId]/route");
const { GET: recentChats } = await import("@/app/api/chat/route");
const { GET: unread } = await import("@/app/api/chat/unread/route");
let server: MongoMemoryServer | undefined;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  await ensureSchema(getDb());
});

afterAll(async () => {
  await (globalThis as unknown as { mongoClient?: MongoClient }).mongoClient?.close();
  await server?.stop();
});

beforeEach(async () => {
  await getDb().collection(COLLECTIONS.messages).deleteMany({});
  await getDb().collection(COLLECTIONS.users).deleteMany({});
  const friends = getDb().collection<{ _id: string }>(COLLECTIONS.friendships);
  await friends.deleteMany({});
  const now = new Date();
  const friendships = [
    { _id: pairId("ana", "ben"), from: "ana", to: "ben", status: "accepted", seen: true, createdAt: now, updatedAt: now },
    { _id: pairId("ana", "cy"), from: "cy", to: "ana", status: "accepted", seen: true, createdAt: now, updatedAt: now },
    { _id: pairId("ben", "cy"), from: "ben", to: "cy", status: "pending", seen: false, createdAt: now, updatedAt: now },
  ];
  await friends.insertMany(friendships);
  auth.userId = "ana";
});

const url = (id: string) => `http://localhost/api/chat/${id}`;
const context = (friendId: string) => ({ params: Promise.resolve({ friendId }) });
const get = (id: string, before?: string) => GET(new Request(`${url(id)}${before ? `?${new URLSearchParams({ before })}` : ""}`), context(id));
const getLinkedMessage = (id: string, message: string) => GET(new Request(`${url(id)}?${new URLSearchParams({ message })}`), context(id));
const getSuggestion = (id: string) => GET(new Request(`${url(id)}?suggestion=1`), context(id));
const write = (method: "POST" | "PATCH", id: string, body: string) => (method === "POST" ? POST : PATCH)(
  new Request(url(id), { method, headers: { "Content-Type": "application/json" }, body }), context(id),
);
const send = (id: string, text: string, retryKey: string = randomUUID()) => write("POST", id, JSON.stringify({ text, retryKey }));
const markRead = (id: string, through: string) => write("PATCH", id, JSON.stringify({ through }));

describe("chat API", () => {
  it("returns several conversation starters for friends before and after they send a message", async () => {
    for (const [id, firstName] of [["ana", "Ana"], ["ben", "Ben"]]) {
      await upsertUserAccount({ id, email: `${id}@cuny.test`, firstName, lastName: "Student" });
      await saveUser({
        id, firstName, lastName: "Student", showLastInitialOnly: true,
        age: 20, gender: "female", showGender: false, campusId: "ccny",
        majors: ["Computer Science"], year: "Junior", hobbies: ["Chess"], clubs: [], lookingFor: ["Friends"], socials: [],
      });
    }

    expect(await (await getSuggestion("cy")).json()).toEqual({ suggestions: [] });
    const response = await getSuggestion("ben");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const result = await response.json();
    expect(result.suggestions[0]).toBe("Hi Ben! I saw you're into Chess too. How did you get into it?");
    expect(result.suggestions.length).toBeGreaterThan(1);
    expect(new Set(result.suggestions).size).toBe(result.suggestions.length);
    expect(await (await get("ben")).json()).toEqual({ messages: [], nextBefore: null });

    await send("ben", "Hey, Ben!");
    expect(await (await getSuggestion("ben")).json()).toEqual(result);
    auth.userId = "ben";
    expect((await (await unread()).json()).threads[0].senderName).toBe("Ana S.");
    auth.userId = "cy";
    expect((await getSuggestion("ben")).status).toBe(403);
    auth.userId = null;
    expect((await getSuggestion("ben")).status).toBe(401);
  });

  it("stores a private thread that both friends can read and reply to", async () => {
    expect(await (await get("ben")).json()).toEqual({ messages: [], nextBefore: null });
    const sent = await send("ben", "  Hello, Ben!  ");
    expect(sent.status).toBe(201);
    expect(sent.headers.get("Cache-Control")).toBe("no-store");
    const { message } = await sent.json();
    expect(message).toEqual({ id: expect.any(String), senderId: "ana", text: "Hello, Ben!", createdAt: expect.any(String) });

    auth.userId = "ben";
    expect(await (await get("ana")).json()).toEqual({ messages: [message], nextBefore: null });
    const reply = (await (await send("ana", "Hello, Ana!")).json()).message;
    auth.userId = "ana";
    const history = await get("ben");
    expect(history.headers.get("Cache-Control")).toBe("no-store");
    expect(await history.json()).toEqual({ messages: [message, reply], nextBefore: null });
    expect(await (await get("cy")).json()).toEqual({ messages: [], nextBefore: null });
  });

  it("paginates messages at the same timestamp in stable order", async () => {
    const createdAt = new Date();
    const inserted = Array.from({ length: 105 }, (_, index) => ({
      _id: new ObjectId(), friendshipId: pairId("ana", "ben"), senderId: "ben", recipientId: "ana",
      createdAt, readAt: null, retryKey: randomUUID(), text: String(index),
    }));
    await getDb().collection(COLLECTIONS.messages).insertMany(inserted);
    const first: ChatPage = await (await get("ben")).json();
    const second: ChatPage = await (await get("ben", first.nextBefore!)).json();
    const third: ChatPage = await (await get("ben", second.nextBefore!)).json();
    expect([first.messages.length, second.messages.length, third.messages.length]).toEqual([50, 50, 5]);
    expect(third.nextBefore).toBeNull();
    expect([...third.messages, ...second.messages, ...first.messages].map((message) => message.id))
      .toEqual(inserted.map((message) => message._id.toHexString()));
    expect(await (await getLinkedMessage("ben", third.messages[0].id)).json()).toEqual({ message: third.messages[0] });
    expect((await getLinkedMessage("cy", third.messages[0].id)).status).toBe(404);
    expect((await get("cy", first.nextBefore!)).status).toBe(400);
    expect((await markRead("cy", first.nextBefore!)).status).toBe(400);
  });

  it("deduplicates concurrent retries and rejects changes to the retry payload", async () => {
    const retryKey = randomUUID();
    const [a, b] = await Promise.all([send("ben", "Meet at noon?", retryKey), send("ben", "Meet at noon?", retryKey)]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(await a.json()).toEqual(await b.json());
    expect((await send("ben", "Meet at one?", retryKey)).status).toBe(409);
    expect((await send("cy", "Meet at noon?", retryKey)).status).toBe(409);

    auth.userId = "ben";
    expect((await send("ana", "Yes", retryKey)).status).toBe(201);
    expect(await getDb().collection(COLLECTIONS.messages).countDocuments()).toBe(2);
  });

  it("counts unread messages and reports the latest unread message in each thread", async () => {
    auth.userId = "ben";
    const first = (await (await send("ana", "First")).json()).message;
    const later = (await (await send("ana", "Second")).json()).message;
    auth.userId = "cy";
    const other = (await (await send("ana", "Other thread")).json()).message;
    expect(await (await unread()).json()).toEqual({ friendIds: [], threads: [] });

    auth.userId = "ana";
    const dots = await unread();
    expect(dots.headers.get("Cache-Control")).toBe("no-store");
    const { friendIds, threads } = await dots.json();
    expect(friendIds.sort()).toEqual(["ben", "cy"]);
    expect(threads).toHaveLength(2);
    expect(threads).toEqual(expect.arrayContaining([
      { friendId: "ben", count: 2, latestMessageId: later.id, senderName: null },
      { friendId: "cy", count: 1, latestMessageId: other.id, senderName: null },
    ]));
    await get("ben");
    expect(await (await markRead("ben", first.id)).json()).toEqual({ read: true });
    expect((await (await unread()).json()).threads).toEqual(expect.arrayContaining([
      { friendId: "ben", count: 1, latestMessageId: later.id, senderName: null },
      { friendId: "cy", count: 1, latestMessageId: other.id, senderName: null },
    ]));
    const outgoing = (await (await send("ben", "Reply")).json()).message;
    expect((await markRead("ben", later.id)).status).toBe(200);
    expect(await (await unread()).json()).toEqual({
      friendIds: ["cy"], threads: [{ friendId: "cy", count: 1, latestMessageId: other.id, senderName: null }],
    });

    auth.userId = "ben";
    expect(await (await unread()).json()).toEqual({
      friendIds: ["ana"], threads: [{ friendId: "ana", count: 1, latestMessageId: outgoing.id, senderName: null }],
    });
    await markRead("ana", outgoing.id);
    expect(await (await unread()).json()).toEqual({ friendIds: [], threads: [] });
  });

  it("keeps read conversations in recent message order and moves a sent reply to the top", async () => {
    auth.userId = "ben";
    await send("ana", "Older unread message");
    auth.userId = "cy";
    const { message } = await (await send("ana", "Newer message")).json();

    auth.userId = "ana";
    const recent = await recentChats();
    expect(recent.headers.get("Cache-Control")).toBe("no-store");
    expect(await recent.json()).toEqual({ friendIds: ["cy", "ben"] });
    expect((await markRead("cy", message.id)).status).toBe(200);
    expect(await (await recentChats()).json()).toEqual({ friendIds: ["cy", "ben"] });

    expect((await send("ben", "New reply")).status).toBe(201);
    expect(await (await recentChats()).json()).toEqual({ friendIds: ["ben", "cy"] });

    await getDb().collection<{ _id: string }>(COLLECTIONS.friendships).deleteOne({ _id: pairId("ana", "ben") });
    expect(await (await recentChats()).json()).toEqual({ friendIds: ["cy"] });
    auth.userId = null;
    expect((await recentChats()).status).toBe(401);
  });

  it("requires a signed-in participant with an accepted friendship", async () => {
    const message = (await (await send("ben", "Private message")).json()).message;
    auth.userId = null;
    expect((await get("ben")).status).toBe(401);
    expect((await getLinkedMessage("ben", message.id)).status).toBe(401);
    expect((await send("ben", "Test")).status).toBe(401);
    expect((await markRead("ben", message.id)).status).toBe(401);
    expect((await unread()).status).toBe(401);

    auth.userId = "cy";
    expect((await get("ben")).status).toBe(403);
    expect((await getLinkedMessage("ben", message.id)).status).toBe(403);
    expect((await send("ben", "Test")).status).toBe(403);
    expect((await markRead("ben", message.id)).status).toBe(403);
    expect((await get("stranger")).status).toBe(403);
    expect((await get("cy")).status).toBe(403);
    expect((await get("ana", message.id)).status).toBe(400);
    expect((await markRead("ana", message.id)).status).toBe(400);
    expect(await (await unread()).json()).toEqual({ friendIds: [], threads: [] });
  });

  it("rejects malformed, oversized, and spoofed input", async () => {
    expect((await get("bad|user")).status).toBe(400);
    expect((await get("ben", "bad-cursor")).status).toBe(400);
    expect((await getLinkedMessage("ben", "bad-cursor")).status).toBe(400);
    expect((await markRead("ben", "bad-cursor")).status).toBe(400);
    expect((await send("ben", " \n ")).status).toBe(400);
    expect((await send("ben", "x".repeat(2_001))).status).toBe(400);
    expect((await send("ben", "Hello", "bad-key")).status).toBe(400);
    expect((await write("POST", "ben", "{")).status).toBe(400);
    expect((await write("POST", "ben", "x".repeat(16_001))).status).toBe(413);
    expect((await write("POST", "ben", JSON.stringify({ text: "Test", retryKey: randomUUID(), senderId: "cy" }))).status).toBe(400);
    expect((await POST(new Request(url("ben"), { method: "POST", body: "{}" }), context("ben"))).status).toBe(415);
  });
});
