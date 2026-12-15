import { MongoMemoryServer } from "mongodb-memory-server";
import type { MongoClient } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { COLLECTIONS, ensureSchema } from "@/lib/db/schema";
import { MAX_AVATAR_BYTES } from "@/lib/avatar";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({ currentUserId: async () => auth.userId }));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { PUT, DELETE } = await import("@/app/api/avatar/route");
const { GET } = await import("@/app/api/avatar/[id]/route");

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

beforeEach(async () => {
  auth.userId = "ana";
  await getDb().collection(COLLECTIONS.avatars).deleteMany({});
});

const jpeg = (fill = 1) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(60).fill(fill)]);
const webp = new Uint8Array([..."RIFF"].map((c) => c.charCodeAt(0)).concat([1, 2, 3, 4], [..."WEBPVP8 "].map((c) => c.charCodeAt(0))));

const put = (body: BodyInit, type = "image/jpeg") =>
  PUT(new Request("http://localhost/api/avatar", { method: "PUT", body, headers: { "Content-Type": type } }));

const get = (id: string, headers: HeadersInit = {}) =>
  GET(new Request(`http://localhost/api/avatar/${id}`, { headers }), { params: Promise.resolve({ id }) });

describe("/api/avatar", () => {
  it("saves a photo that any signed-in student can load", async () => {
    expect((await put(jpeg())).status).toBe(200);
    auth.userId = "ben";
    const res = await get("ana");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(jpeg());
  });

  it("stores the type it found in the bytes, not the one the browser sent", async () => {
    expect((await put(webp, "image/jpeg")).status).toBe(200);
    expect((await get("ana")).headers.get("Content-Type")).toBe("image/webp");
  });

  it("replaces the photo instead of adding a second one", async () => {
    await put(jpeg(1));
    await put(jpeg(2));
    expect(await getDb().collection(COLLECTIONS.avatars).countDocuments()).toBe(1);
    expect(new Uint8Array(await (await get("ana")).arrayBuffer())).toEqual(jpeg(2));
  });

  it("answers 304 when the browser already has this version", async () => {
    await put(jpeg());
    const etag = (await get("ana")).headers.get("ETag")!;
    expect(etag).toBeTruthy();
    expect((await get("ana", { "If-None-Match": etag })).status).toBe(304);
    await new Promise((r) => setTimeout(r, 5));
    await put(jpeg(2));
    expect((await get("ana", { "If-None-Match": etag })).status).toBe(200);
  });

  it("removes the photo", async () => {
    await put(jpeg());
    expect((await DELETE()).status).toBe(200);
    expect((await get("ana")).status).toBe(404);
  });

  it("answers 404 for a student without a photo, and the browser checks again next time", async () => {
    const res = await get("nobody");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  it("rejects files that aren't JPEG, PNG, or WebP", async () => {
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>");
    expect((await put(svg, "image/svg+xml")).status).toBe(415);
    expect((await put(new Uint8Array())).status).toBe(415);
    expect(await getDb().collection(COLLECTIONS.avatars).countDocuments()).toBe(0);
  });

  it("rejects a photo over the size limit", async () => {
    const big = new Uint8Array(MAX_AVATAR_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect((await put(big)).status).toBe(413);
    expect(await getDb().collection(COLLECTIONS.avatars).countDocuments()).toBe(0);
  });

  it("needs a signed-in student for every action", async () => {
    auth.userId = null;
    expect((await put(jpeg())).status).toBe(401);
    expect((await DELETE()).status).toBe(401);
    expect((await get("ana")).status).toBe(401);
  });
});
