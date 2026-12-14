import { MongoMemoryServer } from "mongodb-memory-server";
import type { MongoClient } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { COLLECTIONS, ensureSchema } from "@/lib/db/schema";
import { getAccount, listUsersByCampus, upsertUserAccount } from "@/lib/db/users";
import { getSchedules, saveSchedule } from "@/lib/db/schedules";
import { emptySchedule } from "@/lib/schedule/model";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({ currentUserId: async () => auth.userId }));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { GET, POST } = await import("@/app/api/profile/route");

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
  auth.userId = "workos_user_1";
  await getDb().collection(COLLECTIONS.users).deleteMany({});
  await getDb().collection(COLLECTIONS.schedules).deleteMany({});
  await upsertUserAccount({ id: "workos_user_1", email: "ron@cuny.test", firstName: "Ron", lastName: null });
});

const profile = {
  firstName: "Ron",
  lastName: "Vasserman",
  showLastInitialOnly: true,
  age: 21,
  gender: "male",
  showGender: false,
  campusId: "ccny",
  majors: ["Computer Science"],
  year: "Senior",
  hobbies: ["Chess"],
  clubs: [],
  lookingFor: ["Study mates"],
  socials: [{ label: "GitHub", url: "github.com/ronvass" }],
};

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/profile", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("/api/profile", () => {
  it("prefills from the login account before onboarding", async () => {
    const res = await GET();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ userId: "workos_user_1", profile: null, account: { firstName: "Ron", lastName: "" } });
  });

  it("saves a valid profile, which then shows up for classmates on the campus", async () => {
    expect((await post(profile)).status).toBe(200);
    const { profile: saved } = await (await GET()).json();
    expect(saved).toMatchObject({ id: "workos_user_1", campusId: "ccny", year: "Senior" });
    // The link was normalized to https.
    expect(saved.socials).toEqual([{ label: "GitHub", url: "https://github.com/ronvass" }]);
    expect((await getAccount("workos_user_1"))?.onboardingCompleted).toBe(true);
    expect((await listUsersByCampus("ccny")).map((u) => u.id)).toEqual(["workos_user_1"]);
  });

  it("requires sign-in", async () => {
    auth.userId = null;
    expect((await GET()).status).toBe(401);
    expect((await post(profile)).status).toBe(401);
  });

  it("rejects invalid profiles and unsafe links", async () => {
    const bad = async (patch: object) => (await post({ ...profile, ...patch })).status;
    expect(await bad({ campusId: "nyu" })).toBe(400);
    expect(await bad({ year: "Super senior" })).toBe(400);
    expect(await bad({ age: 7 })).toBe(400);
    expect(await bad({ majors: [] })).toBe(400);
    expect(await bad({ firstName: "  " })).toBe(400);
    expect(await bad({ socials: [{ label: "x", url: "javascript:alert(1)" }] })).toBe(400);
    expect((await post("{nope")).status).toBe(400);
    expect((await post("x".repeat(20_001))).status).toBe(413);
    expect(await getAccount("workos_user_1")).toMatchObject({ onboardingCompleted: false });
  });

  it("accepts a blank age, stored as 0", async () => {
    expect((await post({ ...profile, age: 0 })).status).toBe(200);
    expect((await (await GET()).json()).profile).toMatchObject({ age: 0 });
  });

  it("refuses when the login account record is missing", async () => {
    auth.userId = "workos_user_without_record";
    expect((await post(profile)).status).toBe(409);
  });
});

describe("getSchedules", () => {
  it("returns saved schedules by user id and skips users without one", async () => {
    await saveSchedule("workos_user_1", emptySchedule("manual"));
    const found = await getSchedules(["workos_user_1", "nobody"]);
    expect([...found.keys()]).toEqual(["workos_user_1"]);
    expect(found.get("workos_user_1")).toEqual(emptySchedule("manual"));
    expect((await getSchedules([])).size).toBe(0);
  });

  it("leaves out the PDF text and other fields matching doesn't use", async () => {
    await saveSchedule("workos_user_1", { ...emptySchedule("schedule-builder"), text: "x".repeat(1000), printedBy: "Ron" });
    expect((await getSchedules(["workos_user_1"])).get("workos_user_1")).toEqual(emptySchedule("schedule-builder"));
  });
});
