import { currentUser, mockUsers } from "@/lib/mock-data";
import type { User } from "@/lib/types";
import type { ConnectionStatus, FriendsService } from "@/lib/friends/service";

type RequestState = "pending" | "accepted" | "declined" | "cancelled";

interface MockRequest {
  requesterId: string;
  recipientId: string;
  status: RequestState;
  seenAt: number | null;
  createdAt: number;
  updatedAt: number;
}

interface StoredState {
  version: 1;
  requests: MockRequest[];
}

interface FriendsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface MockFriendsService extends FriendsService {
  /** Client code should call this after mount to load persisted state. */
  hydrate(): Promise<void>;
  simulateIncomingRequest(userId: string): Promise<void>;
  reset(): Promise<void>;
}

export interface MockFriendsServiceOptions {
  currentUser?: User;
  storage?: FriendsStorage | null;
  delayMs?: number;
}

const STORAGE_PREFIX = "cuny-buddies:friends:v1:";
const INITIAL_TIMESTAMP = 1;

export function mockFriendsStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

function seedRequests(userId: string): MockRequest[] {
  if (userId !== currentUser.id) return [];

  return [
    {
      requesterId: "maya-r",
      recipientId: userId,
      status: "pending",
      seenAt: null,
      createdAt: INITIAL_TIMESTAMP,
      updatedAt: INITIAL_TIMESTAMP,
    },
    {
      requesterId: "devin-k",
      recipientId: userId,
      status: "pending",
      seenAt: null,
      createdAt: INITIAL_TIMESTAMP + 1,
      updatedAt: INITIAL_TIMESTAMP + 1,
    },
    {
      requesterId: userId,
      recipientId: "aisha-n",
      status: "accepted",
      seenAt: null,
      createdAt: INITIAL_TIMESTAMP + 2,
      updatedAt: INITIAL_TIMESTAMP + 2,
    },
    {
      requesterId: userId,
      recipientId: "leo-p",
      status: "pending",
      seenAt: null,
      createdAt: INITIAL_TIMESTAMP + 3,
      updatedAt: INITIAL_TIMESTAMP + 3,
    },
  ];
}

function isRequestState(value: unknown): value is RequestState {
  return (
    value === "pending" ||
    value === "accepted" ||
    value === "declined" ||
    value === "cancelled"
  );
}

function decodeState(value: string): StoredState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    throw new Error("Saved mock friend data is not valid JSON.", {
      cause: error,
    });
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("version" in parsed) ||
    parsed.version !== 1 ||
    !("requests" in parsed) ||
    !Array.isArray(parsed.requests)
  ) {
    throw new Error("Saved mock friend data has an unsupported format.");
  }

  const requests: MockRequest[] = [];
  const pairs = new Set<string>();
  for (const candidate of parsed.requests) {
    if (
      typeof candidate !== "object" ||
      candidate === null ||
      !("requesterId" in candidate) ||
      typeof candidate.requesterId !== "string" ||
      !("recipientId" in candidate) ||
      typeof candidate.recipientId !== "string" ||
      candidate.requesterId === candidate.recipientId ||
      !("status" in candidate) ||
      !isRequestState(candidate.status) ||
      !("seenAt" in candidate) ||
      (candidate.seenAt !== null && typeof candidate.seenAt !== "number") ||
      !("createdAt" in candidate) ||
      typeof candidate.createdAt !== "number" ||
      !("updatedAt" in candidate) ||
      typeof candidate.updatedAt !== "number"
    ) {
      throw new Error("Saved mock friend data contains an invalid request.");
    }

    const key = pairKey(candidate.requesterId, candidate.recipientId);
    if (pairs.has(key)) {
      throw new Error("Saved mock friend data contains a duplicate user pair.");
    }
    pairs.add(key);
    requests.push({
      requesterId: candidate.requesterId,
      recipientId: candidate.recipientId,
      status: candidate.status,
      seenAt: candidate.seenAt,
      createdAt: candidate.createdAt,
      updatedAt: candidate.updatedAt,
    });
  }

  return { version: 1, requests };
}

function pairKey(userA: string, userB: string): string {
  return JSON.stringify([userA, userB].sort());
}

function browserStorage(): FriendsStorage | null {
  return typeof window === "undefined" ? null : window.localStorage;
}

function cloneUser(user: User): User {
  return {
    ...user,
    majors: [...user.majors],
    hobbies: [...user.hobbies],
    clubs: [...user.clubs],
    lookingFor: [...user.lookingFor],
    socials: user.socials.map((social) => ({ ...social })),
  };
}

export function createMockFriendsService(
  options: MockFriendsServiceOptions = {},
): MockFriendsService {
  const signedInUser = options.currentUser ?? currentUser;
  const storageKey = mockFriendsStorageKey(signedInUser.id);
  const delayMs = options.delayMs ?? 300;
  let state: StoredState = {
    version: 1,
    requests: seedRequests(signedInUser.id),
  };
  let hydrated = false;
  let hydration: Promise<void> | null = null;

  function getStorage(): FriendsStorage | null {
    return options.storage === undefined ? browserStorage() : options.storage;
  }

  function persist(next: StoredState) {
    getStorage()?.setItem(storageKey, JSON.stringify(next));
    state = next;
  }

  async function hydrate(): Promise<void> {
    if (hydrated) return;
    if (hydration) return hydration;

    hydration = (async () => {
      const storage = getStorage();
      const saved = storage?.getItem(storageKey);
      if (saved !== null && saved !== undefined) {
        state = decodeState(saved);
      } else {
        storage?.setItem(storageKey, JSON.stringify(state));
      }
      hydrated = true;
    })().catch((error: unknown) => {
      hydration = null;
      throw error;
    });

    return hydration;
  }

  async function prepare(): Promise<void> {
    if (delayMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }
    await hydrate();
  }

  function findRequest(userId: string): MockRequest | undefined {
    const key = pairKey(signedInUser.id, userId);
    return state.requests.find(
      (request) => pairKey(request.requesterId, request.recipientId) === key,
    );
  }

  function replaceRequest(request: MockRequest) {
    const key = pairKey(request.requesterId, request.recipientId);
    const index = state.requests.findIndex(
      (existing) =>
        pairKey(existing.requesterId, existing.recipientId) === key,
    );
    const requests = [...state.requests];
    if (index === -1) requests.push(request);
    else requests[index] = request;
    persist({ version: 1, requests });
  }

  function mockUser(userId: string): User {
    const user =
      userId === signedInUser.id
        ? signedInUser
        : userId === currentUser.id
          ? currentUser
          : mockUsers.find((candidate) => candidate.id === userId);
    if (!user) throw new Error(`No mock profile exists for "${userId}".`);
    return cloneUser(user);
  }

  function requestFrom(
    requesterId: string,
    recipientId: string,
  ): "sent" | "received" | "friends" {
    if (requesterId === recipientId) {
      throw new Error("A user cannot send a friend request to themselves.");
    }

    const key = pairKey(requesterId, recipientId);
    const existing = state.requests.find(
      (request) => pairKey(request.requesterId, request.recipientId) === key,
    );
    const now = Date.now();

    if (existing?.status === "accepted") return "friends";
    if (existing?.status === "pending") {
      if (
        existing.requesterId === requesterId &&
        existing.recipientId === recipientId
      ) {
        return requesterId === signedInUser.id ? "sent" : "received";
      }
      replaceRequest({ ...existing, status: "accepted", updatedAt: now });
      return "friends";
    }
    if (existing?.status === "declined" && existing.requesterId === requesterId) {
      throw new Error("A declined friend request cannot be sent again.");
    }

    replaceRequest({
      requesterId,
      recipientId,
      status: "pending",
      seenAt: null,
      createdAt: now,
      updatedAt: now,
    });
    return requesterId === signedInUser.id ? "sent" : "received";
  }

  const service: MockFriendsService = {
    hydrate,

    async reset(): Promise<void> {
      persist({ version: 1, requests: [] });
      hydrated = true;
      hydration = Promise.resolve();
    },

    async getStatus(userId): Promise<ConnectionStatus> {
      await prepare();
      if (userId === signedInUser.id) return "none";
      const request = findRequest(userId);
      if (!request) return "none";
      if (request.status === "accepted") return "friends";
      if (request.status === "pending") {
        return request.requesterId === signedInUser.id ? "sent" : "received";
      }
      if (request.status === "declined" && request.requesterId === signedInUser.id) {
        return "sent";
      }
      return "none";
    },

    async send(userId): Promise<"sent" | "friends"> {
      await prepare();
      if (userId === signedInUser.id) {
        throw new Error("A user cannot send a friend request to themselves.");
      }
      mockUser(userId);
      const status = requestFrom(signedInUser.id, userId);
      if (status === "received") {
        throw new Error("Unexpected incoming state while sending a request.");
      }
      return status;
    },

    async accept(userId): Promise<boolean> {
      await prepare();
      if (userId === signedInUser.id) return false;
      const request = findRequest(userId);
      if (
        !request ||
        request.status !== "pending" ||
        request.requesterId !== userId ||
        request.recipientId !== signedInUser.id
      ) {
        return false;
      }
      replaceRequest({ ...request, status: "accepted", updatedAt: Date.now() });
      return true;
    },

    async decline(userId): Promise<boolean> {
      await prepare();
      if (userId === signedInUser.id) return false;
      const request = findRequest(userId);
      if (
        !request ||
        request.status !== "pending" ||
        request.requesterId !== userId ||
        request.recipientId !== signedInUser.id
      ) {
        return false;
      }
      replaceRequest({ ...request, status: "declined", updatedAt: Date.now() });
      return true;
    },

    async cancel(userId): Promise<boolean> {
      await prepare();
      if (userId === signedInUser.id) return false;
      const request = findRequest(userId);
      if (
        !request ||
        request.status !== "pending" ||
        request.requesterId !== signedInUser.id ||
        request.recipientId !== userId
      ) {
        return false;
      }
      replaceRequest({ ...request, status: "cancelled", updatedAt: Date.now() });
      return true;
    },

    async listIncoming(): Promise<User[]> {
      await prepare();
      return state.requests
        .filter(
          (request) =>
            request.recipientId === signedInUser.id &&
            request.status === "pending",
        )
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((request) => mockUser(request.requesterId));
    },

    async listFriends(): Promise<User[]> {
      await prepare();
      return state.requests
        .filter(
          (request) =>
            request.status === "accepted" &&
            (request.requesterId === signedInUser.id ||
              request.recipientId === signedInUser.id),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((request) =>
          mockUser(
            request.requesterId === signedInUser.id
              ? request.recipientId
              : request.requesterId,
          ),
        );
    },

    async unseenCount(): Promise<number> {
      await prepare();
      return state.requests.filter(
        (request) =>
          request.recipientId === signedInUser.id &&
          request.status === "pending" &&
          request.seenAt === null,
      ).length;
    },

    async markSeen(): Promise<number> {
      await prepare();
      const now = Date.now();
      let updated = 0;
      const requests = state.requests.map((request) => {
        if (
          request.recipientId !== signedInUser.id ||
          request.status !== "pending" ||
          request.seenAt !== null
        ) {
          return request;
        }
        updated++;
        return { ...request, seenAt: now, updatedAt: now };
      });
      if (updated > 0) persist({ version: 1, requests });
      return updated;
    },

    async simulateIncomingRequest(userId): Promise<void> {
      await prepare();
      if (userId === signedInUser.id) {
        throw new Error("A user cannot send a friend request to themselves.");
      }
      mockUser(userId);
      requestFrom(userId, signedInUser.id);
    },
  };

  return service;
}

export const mockFriendsService = createMockFriendsService();
