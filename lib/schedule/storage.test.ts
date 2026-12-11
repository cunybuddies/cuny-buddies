import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptySchedule } from "@/lib/schedule/model";
import { saveSchedule } from "@/lib/schedule/storage";

const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("saveSchedule", () => {
  it("sends a saved schedule to the account", () => {
    const schedule = emptySchedule("manual");
    expect(saveSchedule(schedule)).toBe("saved");
    expect(fetchMock).toHaveBeenCalledWith("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: store.get("cuny-buddies:schedule"),
    });
  });

  it("sends nothing for an invalid schedule", () => {
    const invalid = { ...emptySchedule("manual"), source: "fax" } as never;
    expect(saveSchedule(invalid)).toBe("invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the browser copy when the request fails", () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(saveSchedule(emptySchedule("manual"))).toBe("saved");
    expect(store.has("cuny-buddies:schedule")).toBe(true);
  });
});
