import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptySchedule } from "@/lib/schedule/model";
import { clearSchedule, fetchSchedule, loadSchedule, saveSchedule } from "@/lib/schedule/storage";

const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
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

describe("saveSchedule upload result", () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("reports true when the account saved it", async () => {
    const onUpload = vi.fn();
    saveSchedule(emptySchedule("manual"), onUpload);
    await settle();
    expect(onUpload).toHaveBeenCalledWith(true);
  });

  it("reports false when the server refuses it", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const onUpload = vi.fn();
    saveSchedule(emptySchedule("manual"), onUpload);
    await settle();
    expect(onUpload).toHaveBeenCalledWith(false);
  });

  it("reports false when the request fails", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const onUpload = vi.fn();
    saveSchedule(emptySchedule("manual"), onUpload);
    await settle();
    expect(onUpload).toHaveBeenCalledWith(false);
  });

  it("reports only the latest save", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const first = vi.fn();
    const second = vi.fn();
    saveSchedule(emptySchedule("manual"), first);
    saveSchedule(emptySchedule("manual"), second);
    await settle();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(true);
  });
});

describe("fetchSchedule", () => {
  it("returns the account's schedule and keeps it in this browser", async () => {
    const schedule = emptySchedule("manual");
    fetchMock.mockResolvedValueOnce(Response.json({ schedule }));
    expect(await fetchSchedule()).toEqual(schedule);
    expect(fetchMock).toHaveBeenCalledWith("/api/schedule");
    expect(loadSchedule()).toEqual(schedule);
  });

  it("returns null when the account has no schedule", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ schedule: null }));
    expect(await fetchSchedule()).toBeNull();
    expect(store.size).toBe(0);
  });

  it("returns null when signed out or offline", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Sign in" }, { status: 401 }));
    expect(await fetchSchedule()).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchSchedule()).toBeNull();
  });
});

describe("clearSchedule", () => {
  it("removes this browser's copy", () => {
    saveSchedule(emptySchedule("manual"));
    clearSchedule();
    expect(loadSchedule()).toBeNull();
  });

  it("does not throw when storage is unavailable", () => {
    vi.stubGlobal("localStorage", {
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    expect(() => clearSchedule()).not.toThrow();
  });
});
