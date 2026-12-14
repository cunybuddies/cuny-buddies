import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptySchedule } from "@/lib/schedule/model";
import {
  clearSchedule,
  fetchSchedule,
  loadPreferredSchedule,
  loadSchedule,
  saveSchedule,
  unsavedReason,
} from "@/lib/schedule/storage";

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

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("saveSchedule", () => {
  it("sends a saved schedule to the account", async () => {
    const schedule = emptySchedule("manual");
    expect(saveSchedule(schedule)).toBe("saved");
    await settle();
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

  it("still sends the schedule to the account when the browser can't store it", async () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    });
    const onUpload = vi.fn();
    expect(saveSchedule(emptySchedule("manual"), onUpload)).toBe("unavailable");
    await settle();
    expect(fetchMock).toHaveBeenCalledWith("/api/schedule", expect.objectContaining({ method: "POST" }));
    expect(onUpload).toHaveBeenCalledWith(true);
  });

  it("keeps the browser copy when the request fails", () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(saveSchedule(emptySchedule("manual"))).toBe("saved");
    expect(store.has("cuny-buddies:schedule")).toBe(true);
  });
});

describe("saveSchedule upload result", () => {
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

  it("waits for the first upload to finish before sending the next", async () => {
    let finishFirst!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
    const first = { ...emptySchedule("manual"), warnings: ["first"] };
    const second = { ...emptySchedule("manual"), warnings: ["second"] };
    const onUpload = vi.fn();
    saveSchedule(first);
    saveSchedule(second, onUpload);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    finishFirst(new Response(null, { status: 200 }));
    await settle();
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(init!.body as string).warnings);
    expect(bodies).toEqual([["first"], ["second"]]);
    expect(onUpload).toHaveBeenCalledWith(true);
  });

  it("still sends the next upload when the previous one fails", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const onUpload = vi.fn();
    saveSchedule(emptySchedule("manual"));
    saveSchedule(emptySchedule("manual"), onUpload);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUpload).toHaveBeenCalledWith(true);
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

describe("loadPreferredSchedule", () => {
  it("prefers the account's schedule over an older browser copy", async () => {
    store.set("cuny-buddies:schedule", JSON.stringify(emptySchedule("manual")));
    const account = { ...emptySchedule("manual"), warnings: ["from the account"] };
    fetchMock.mockResolvedValueOnce(Response.json({ schedule: account }));
    expect(await loadPreferredSchedule()).toEqual(account);
    expect(loadSchedule()).toEqual(account);
  });

  it("falls back to the browser copy when signed out or offline", async () => {
    const local = emptySchedule("manual");
    store.set("cuny-buddies:schedule", JSON.stringify(local));
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Sign in" }, { status: 401 }));
    expect(await loadPreferredSchedule()).toEqual(local);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await loadPreferredSchedule()).toEqual(local);
  });

  it("returns null when neither has a schedule", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ schedule: null }));
    expect(await loadPreferredSchedule()).toBeNull();
  });
});

describe("unsavedReason", () => {
  it("allows moving on when nothing changed or the account saved it", () => {
    expect(unsavedReason("idle", null)).toBeNull();
    expect(unsavedReason("saved", true)).toBeNull();
    expect(unsavedReason("unavailable", true)).toBeNull();
  });

  it("blocks while the account upload is still in progress", () => {
    expect(unsavedReason("saved", null)).toMatch(/still saving/i);
    expect(unsavedReason("unavailable", null)).toMatch(/still saving/i);
  });

  it("blocks when the account upload failed or the change is invalid", () => {
    expect(unsavedReason("saved", false)).toMatch(/try again/i);
    expect(unsavedReason("unavailable", false)).toMatch(/try again/i);
    expect(unsavedReason("invalid", null)).toMatch(/isn't saved/i);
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
