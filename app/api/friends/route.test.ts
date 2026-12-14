import { MongoMemoryServer } from "mongodb-memory-server";
import type { MongoClient } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { COLLECTIONS, ensureSchema } from "@/lib/db/schema";
import { getUsers, saveUser, upsertUserAccount } from "@/lib/db/users";
import { pairId, sendFriendRequest } from "@/lib/db/friends";
import type { User } from "@/lib/types";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({ currentUserId: async () => auth.userId }));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { GET, POST } = await import("@/app/api/friends/route");

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  await ensureSchema(getDb());
});

afterAll(async () => {
  await (globalThis as unknown as { mongoClient: MongoClient }).mongoClient.close();
  await server.stop();
});

const profile = (id: string, firstName: string): User => ({
  id,
  firstName,
  lastName: "Student",
  showLastInitialOnly: true,
  age: 20,
  gender: "female",
  showGender: false,
  campusId: "ccny",
  majors: ["Computer Science"],
  year: "Junior",
  hobbies: [],
  clubs: [],
  lookingFor: ["Friends"],
  socials: [],
});

beforeEach(async () => {
  for (const name of [COLLECTIONS.users, COLLECTIONS.friendships]) await getDb().collection(name).deleteMany({});
  for (const [id, name] of [["ana", "Ana"], ["ben", "Ben"], ["cy", "Cy"]]) {
    await upsertUserAccount({ id, email: `${id}@cuny.test`, firstName: name, lastName: "Student" });
    await saveUser(profile(id, name));
  }
  // Signed in but never finished onboarding.
  await upsertUserAccount({ id: "new", email: "new@cuny.test", firstName: "New", lastName: null });
  auth.userId = "ana";
});

const as = (userId: string | null) => {
  auth.userId = userId;
};
const get = async (query: string) => (await GET(new Request(`http://localhost/api/friends?${query}`))).json();
const act = (action: string, userId?: string) =>
  POST(new Request("http://localhost/api/friends", { method: "POST", body: JSON.stringify({ action, userId }) }));
const result = async (action: string, userId?: string) => (await (await act(action, userId)).json()).result;

describe("/api/friends", () => {
  it("sends a request the other student sees, and accepting makes both friends", async () => {
    expect(await result("send", "ben")).toBe("sent");
    expect(await get("user=ben")).toEqual({ status: "sent" });

    as("ben");
    expect(await get("user=ana")).toEqual({ status: "received" });
    expect(await get("unseen")).toEqual({ count: 1 });
    expect((await get("list=incoming")).users.map((u: User) => u.id)).toEqual(["ana"]);
    expect(await result("markSeen")).toBe(1);
    expect(await get("unseen")).toEqual({ count: 0 });

    expect(await result("accept", "ana")).toBe(true);
    expect((await get("list=friends")).users.map((u: User) => u.id)).toEqual(["ana"]);
    as("ana");
    expect(await get("user=ben")).toEqual({ status: "friends" });
    expect((await get("list=friends")).users.map((u: User) => u.firstName)).toEqual(["Ben"]);
  });

  it("turns crossed requests into a friendship", async () => {
    await result("send", "ben");
    as("ben");
    expect(await result("send", "ana")).toBe("friends");
    expect(await getDb().collection(COLLECTIONS.friendships).countDocuments()).toBe(1);
  });

  it("lets the sender cancel and the recipient decline, but not the other way round", async () => {
    await result("send", "ben");
    expect(await result("accept", "ben")).toBe(false); // can't accept your own request
    expect(await result("decline", "ben")).toBe(false);
    expect(await result("cancel", "ben")).toBe(true);
    expect(await get("user=ben")).toEqual({ status: "none" });

    await result("send", "ben");
    as("ben");
    expect(await result("cancel", "ana")).toBe(false);
    expect(await result("decline", "ana")).toBe(true);
    expect(await get("user=ana")).toEqual({ status: "none" });
  });

  it("keeps sending idempotent and the pair id order-independent", async () => {
    expect(await result("send", "cy")).toBe("sent");
    expect(await result("send", "cy")).toBe("sent");
    expect(pairId("ana", "cy")).toBe(pairId("cy", "ana"));
    expect(await getDb().collection(COLLECTIONS.friendships).countDocuments()).toBe(1);
  });

  it("settles simultaneous requests from both sides as friends", async () => {
    const [a, b] = await Promise.all([sendFriendRequest("ana", "cy"), sendFriendRequest("cy", "ana")]);
    expect([a, b]).toContain("friends");
    expect(await get("user=cy")).toEqual({ status: "friends" });
  });

  it("only connects students with a finished profile", async () => {
    expect((await act("send", "new")).status).toBe(404);
    expect((await act("send", "nobody")).status).toBe(404);
    expect((await act("send", "ana")).status).toBe(404); // yourself

    // A sender without a finished profile can't raise anyone's badge.
    as("new");
    expect((await act("send", "ben")).status).toBe(404);
    as("ben");
    expect(await get("unseen")).toEqual({ count: 0 });
  });

  it("counts unseen requests only from students the recipient can see", async () => {
    // A request left over from a student who later lost their profile.
    await getDb().collection<{ _id: string; from: string; to: string; status: string; seen: boolean; createdAt: Date; updatedAt: Date }>(COLLECTIONS.friendships).insertOne({
      _id: pairId("new", "ben"), from: "new", to: "ben", status: "pending", seen: false, createdAt: new Date(), updatedAt: new Date(),
    });
    as("ben");
    expect(await get("unseen")).toEqual({ count: 0 });
    expect((await get("list=incoming")).users).toEqual([]);
  });

  it("sends only what the other student chose to show", async () => {
    await result("send", "ben");
    as("ben");
    const [ana] = (await get("list=incoming")).users;
    expect(ana).toMatchObject({ firstName: "Ana", lastName: "S", age: 0 }); // initial only
    expect(ana).not.toHaveProperty("gender"); // hidden
    expect(ana).not.toHaveProperty("email");

    await getDb().collection<{ _id: string }>(COLLECTIONS.users).updateOne({ _id: "ana" }, { $set: { showLastInitialOnly: false, showGender: true } });
    expect((await get("list=incoming")).users[0]).toMatchObject({ lastName: "Student", gender: "female" });
  });

  it("returns every status in one call", async () => {
    await result("send", "ben");
    as("cy");
    await result("send", "ana");
    as("ana");
    expect(await get("list=statuses")).toEqual({ statuses: { ben: "sent", cy: "received" } });
  });

  it("rejects signed-out and malformed requests", async () => {
    as(null);
    expect((await GET(new Request("http://localhost/api/friends?unseen"))).status).toBe(401);
    expect((await act("send", "ben")).status).toBe(401);

    as("ana");
    expect((await GET(new Request("http://localhost/api/friends"))).status).toBe(400);
    expect((await act("befriend", "ben")).status).toBe(400);
    expect((await act("send")).status).toBe(400);
    const bad = await POST(new Request("http://localhost/api/friends", { method: "POST", body: "{" }));
    expect(bad.status).toBe(400);
    const big = await POST(new Request("http://localhost/api/friends", { method: "POST", body: "x".repeat(2_000) }));
    expect(big.status).toBe(413);
  });

  it("returns friends' profiles without account fields", async () => {
    const [ben] = await getUsers(["ben", "missing"]);
    expect(ben).not.toHaveProperty("email");
    expect(await getUsers(["new"])).toEqual([]);
  });
});
