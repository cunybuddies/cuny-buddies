import { afterEach, describe, expect, it, vi } from "vitest";
import { mockUsers } from "@/lib/mock-data";
import {
  createMockFriendsService,
  mockFriendsStorageKey,
} from "@/lib/friends/mock-service";

function createMemoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

const fastService = (storage = createMemoryStorage()) =>
  createMockFriendsService({ storage, delayMs: 0 });

describe("mock friends service", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with incoming requests, an existing friend, and an outgoing request", async () => {
    const service = fastService();

    await expect(service.getStatus("maya-r")).resolves.toBe("received");
    await expect(service.getStatus("devin-k")).resolves.toBe("received");
    await expect(service.getStatus("aisha-n")).resolves.toBe("friends");
    await expect(service.getStatus("leo-p")).resolves.toBe("sent");
    expect((await service.listIncoming()).map((user) => user.id)).toEqual([
      "devin-k",
      "maya-r",
    ]);
    expect((await service.listFriends()).map((user) => user.id)).toEqual([
      "aisha-n",
    ]);
  });

  it("rejects requests to yourself", async () => {
    const service = fastService();

    await expect(service.send("me")).rejects.toThrow(/themselves/i);
    await expect(service.simulateIncomingRequest("me")).rejects.toThrow(
      /themselves/i,
    );
    await expect(service.getStatus("me")).resolves.toBe("none");
  });

  it("turns a crossed request into a friendship", async () => {
    const service = fastService();

    await expect(service.send("maya-r")).resolves.toBe("friends");
    await expect(service.getStatus("maya-r")).resolves.toBe("friends");
    expect((await service.listFriends()).map((user) => user.id)).toContain(
      "maya-r",
    );
    expect((await service.listIncoming()).map((user) => user.id)).not.toContain(
      "maya-r",
    );
  });

  it("keeps a declined request silent for its sender and prevents resending", async () => {
    const storage = createMemoryStorage();
    const recipient = fastService(storage);

    await expect(recipient.decline("maya-r")).resolves.toBe(true);
    await expect(recipient.getStatus("maya-r")).resolves.toBe("none");

    const savedState = storage.getItem(mockFriendsStorageKey("me"));
    expect(savedState).not.toBeNull();
    storage.setItem(mockFriendsStorageKey("maya-r"), savedState!);

    const sender = createMockFriendsService({
      currentUser: mockUsers.find((user) => user.id === "maya-r")!,
      storage,
      delayMs: 0,
    });
    await expect(sender.getStatus("me")).resolves.toBe("sent");
    await expect(sender.send("me")).rejects.toThrow(/declined/i);
  });

  it("allows only the recipient to accept or decline", async () => {
    const service = fastService();

    await expect(service.accept("leo-p")).resolves.toBe(false);
    await expect(service.decline("leo-p")).resolves.toBe(false);
    await expect(service.accept("maya-r")).resolves.toBe(true);
    await expect(service.getStatus("maya-r")).resolves.toBe("friends");
  });

  it("allows only the sender to cancel", async () => {
    const service = fastService();

    await expect(service.cancel("maya-r")).resolves.toBe(false);
    await expect(service.cancel("leo-p")).resolves.toBe(true);
    await expect(service.getStatus("leo-p")).resolves.toBe("none");
  });

  it("counts unseen incoming requests and marks only those requests seen", async () => {
    const service = fastService();

    await expect(service.unseenCount()).resolves.toBe(2);
    await expect(service.markSeen()).resolves.toBe(2);
    await expect(service.unseenCount()).resolves.toBe(0);
    await expect(service.markSeen()).resolves.toBe(0);
  });

  it("persists updated state for the next service instance", async () => {
    const storage = createMemoryStorage();
    const first = fastService(storage);

    await first.cancel("leo-p");
    const refreshed = fastService(storage);

    await expect(refreshed.getStatus("leo-p")).resolves.toBe("none");
  });

  it("reads localStorage only when explicitly hydrated after mount", async () => {
    const storage = createMemoryStorage();
    const service = fastService(storage);

    expect(storage.getItem).not.toHaveBeenCalled();
    await service.hydrate();
    expect(storage.getItem).toHaveBeenCalledWith(
      mockFriendsStorageKey("me"),
    );
  });

  it("lets the mock dev hook simulate a crossed incoming request", async () => {
    const service = fastService();

    await service.simulateIncomingRequest("leo-p");
    await expect(service.getStatus("leo-p")).resolves.toBe("friends");
  });

  it("resets mock state so a fresh incoming request can be simulated", async () => {
    const storage = createMemoryStorage();
    const service = fastService(storage);

    await service.reset();
    const refreshed = fastService(storage);
    await expect(refreshed.listIncoming()).resolves.toEqual([]);
    await expect(refreshed.unseenCount()).resolves.toBe(0);
    await refreshed.simulateIncomingRequest("maya-r");
    await expect(refreshed.getStatus("maya-r")).resolves.toBe("received");
    await expect(refreshed.unseenCount()).resolves.toBe(1);
  });

  it("delays service operations by about 300 milliseconds by default", async () => {
    vi.useFakeTimers();
    const service = createMockFriendsService({ storage: null });
    let resolved = false;
    const request = service.getStatus("maya-r").then((status) => {
      resolved = true;
      return status;
    });

    await vi.advanceTimersByTimeAsync(299);
    expect(resolved).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(request).resolves.toBe("received");
  });
});
