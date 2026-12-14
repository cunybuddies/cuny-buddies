"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { currentUser, mockUsers } from "@/lib/mock-data";
import { mockFriendsService } from "@/lib/friends/mock-service";
import type { MockFriendsService } from "@/lib/friends/mock-service";
import type { User } from "@/lib/types";
import type {
  ConnectionStatus,
  FriendsService,
} from "@/lib/friends/service";

interface FriendsContextValue {
  service: FriendsService;
  currentUserId: string;
  statuses: Partial<Record<string, ConnectionStatus>>;
  incomingRequests: User[];
  friends: User[];
  unseenCount: number;
  ready: boolean;
  error: string | null;
  refreshStatus(userId: string): Promise<ConnectionStatus>;
  setStatus(userId: string, status: ConnectionStatus): void;
  refreshIncoming(): Promise<User[]>;
  refreshFriends(): Promise<User[]>;
  acceptIncoming(userId: string): Promise<void>;
  declineIncoming(userId: string): Promise<void>;
  developmentTools: FriendsDevelopmentTools | null;
}

interface FriendsDevelopmentTools {
  users: User[];
  simulateIncomingRequest(userId: string): Promise<void>;
  reset(): Promise<void>;
}

interface FriendsState {
  service: FriendsService;
  statuses: Partial<Record<string, ConnectionStatus>>;
  incomingRequests: User[];
  friends: User[];
  unseenCount: number;
  ready: boolean;
  error: string | null;
}

const FriendsContext = createContext<FriendsContextValue | null>(null);

function stateForService(
  state: FriendsState,
  service: FriendsService,
): FriendsState {
  return state.service === service
    ? state
    : {
        service,
        statuses: {},
        incomingRequests: [],
        friends: [],
        unseenCount: 0,
        ready: true,
        error: null,
      };
}

function isDevelopmentMockService(
  service: FriendsService,
): service is MockFriendsService {
  return (
    "simulateIncomingRequest" in service &&
    typeof service.simulateIncomingRequest === "function" &&
    "reset" in service &&
    typeof service.reset === "function"
  );
}

function isHydratable(
  service: FriendsService,
): service is FriendsService & { hydrate: () => Promise<void> } {
  return "hydrate" in service && typeof service.hydrate === "function";
}

export function FriendsProvider({
  children,
  service = mockFriendsService,
  currentUserId = currentUser.id,
}: {
  children: ReactNode;
  service?: FriendsService;
  currentUserId?: string;
}) {
  const [state, setState] = useState<FriendsState>(() => ({
    service,
    statuses: {},
    incomingRequests: [],
    friends: [],
    unseenCount: 0,
    ready: false,
    error: null,
  }));

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        if (isHydratable(service)) await service.hydrate();
        const unseenCount = await service.unseenCount();
        if (active) {
          setState({
            service,
            statuses: {},
            incomingRequests: [],
            friends: [],
            unseenCount,
            ready: true,
            error: null,
          });
        }
      } catch (cause) {
        if (active) {
          setState({
            service,
            statuses: {},
            incomingRequests: [],
            friends: [],
            unseenCount: 0,
            ready: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Could not load friend data.",
          });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [service]);

  const refreshStatus = useCallback(
    async (userId: string) => {
      const status = await service.getStatus(userId);
      setState((current) => {
        const base = stateForService(current, service);
        return base.statuses[userId] === status
          ? base
          : { ...base, statuses: { ...base.statuses, [userId]: status } };
      });
      return status;
    },
    [service],
  );

  const setStatus = useCallback(
    (userId: string, status: ConnectionStatus) => {
      setState((current) => {
        const base = stateForService(current, service);
        return {
          ...base,
          statuses: { ...base.statuses, [userId]: status },
        };
      });
    },
    [service],
  );

  const refreshIncoming = useCallback(async () => {
    const [incomingRequests] = await Promise.all([
      service.listIncoming(),
      service.markSeen(),
    ]);
    setState((current) => {
      const base = stateForService(current, service);
      const statuses = { ...base.statuses };
      for (const [userId, status] of Object.entries(statuses)) {
        if (
          status === "received" &&
          !incomingRequests.some((user) => user.id === userId)
        ) {
          statuses[userId] = "none";
        }
      }
      for (const user of incomingRequests) statuses[user.id] = "received";
      return { ...base, incomingRequests, statuses, unseenCount: 0 };
    });
    return incomingRequests;
  }, [service]);

  const refreshFriends = useCallback(async () => {
    const friends = await service.listFriends();
    setState((current) => {
      const base = stateForService(current, service);
      const statuses = { ...base.statuses };
      for (const [userId, status] of Object.entries(statuses)) {
        if (status === "friends" && !friends.some((user) => user.id === userId)) {
          statuses[userId] = "none";
        }
      }
      for (const user of friends) statuses[user.id] = "friends";
      return { ...base, friends, statuses };
    });
    return friends;
  }, [service]);

  const acceptIncoming = useCallback(
    async (userId: string) => {
      const accepted = await service.accept(userId);
      if (!accepted) throw new Error("This friend request is no longer available.");
      setState((current) => {
        const base = stateForService(current, service);
        return {
          ...base,
          incomingRequests: base.incomingRequests.filter(
            (user) => user.id !== userId,
          ),
          friends: base.friends.some((user) => user.id === userId)
            ? base.friends
            : [
                ...base.friends,
                ...base.incomingRequests.filter((user) => user.id === userId),
              ],
          statuses: { ...base.statuses, [userId]: "friends" },
        };
      });
    },
    [service],
  );

  const declineIncoming = useCallback(
    async (userId: string) => {
      const declined = await service.decline(userId);
      if (!declined) throw new Error("This friend request is no longer available.");
      setState((current) => {
        const base = stateForService(current, service);
        return {
          ...base,
          incomingRequests: base.incomingRequests.filter(
            (user) => user.id !== userId,
          ),
          statuses: { ...base.statuses, [userId]: "none" },
        };
      });
    },
    [service],
  );

  const simulateIncomingRequest = useCallback(
    async (userId: string) => {
      if (!isDevelopmentMockService(service)) {
        throw new Error("Mock development tools are unavailable.");
      }
      const status = await service.getStatus(userId);
      if (status !== "none") {
        throw new Error("Reset mock state before using this connected profile.");
      }
      await service.simulateIncomingRequest(userId);
      const [incomingRequests, unseenCount] = await Promise.all([
        service.listIncoming(),
        service.unseenCount(),
      ]);
      setState((current) => {
        const base = stateForService(current, service);
        return {
          ...base,
          incomingRequests,
          unseenCount,
          statuses: { ...base.statuses, [userId]: "received" },
        };
      });
    },
    [service],
  );

  const resetMockState = useCallback(async () => {
    if (!isDevelopmentMockService(service)) {
      throw new Error("Mock development tools are unavailable.");
    }
    await service.reset();
    const [incomingRequests, unseenCount] = await Promise.all([
      service.listIncoming(),
      service.unseenCount(),
    ]);
    setState({
      service,
      statuses: Object.fromEntries(
        mockUsers.map((user) => [user.id, "none" as const]),
      ),
      incomingRequests,
      friends: [],
      unseenCount,
      ready: true,
      error: null,
    });
  }, [service]);

  const developmentTools = useMemo<FriendsDevelopmentTools | null>(() => {
    if (
      process.env.NODE_ENV !== "development" ||
      !isDevelopmentMockService(service)
    ) {
      return null;
    }
    return {
      users: mockUsers.filter((user) => user.id !== currentUserId),
      simulateIncomingRequest,
      reset: resetMockState,
    };
  }, [service, currentUserId, simulateIncomingRequest, resetMockState]);

  const value = useMemo(() => {
    const activeState =
      state.service === service
        ? state
        : {
            service,
            statuses: {},
            incomingRequests: [],
            friends: [],
            unseenCount: 0,
            ready: false,
            error: null,
          };
    return {
      service,
      currentUserId,
      statuses: activeState.statuses,
      incomingRequests: activeState.incomingRequests,
      friends: activeState.friends,
      unseenCount: activeState.unseenCount,
      ready: activeState.ready,
      error: activeState.error,
      refreshStatus,
      setStatus,
      refreshIncoming,
      refreshFriends,
      acceptIncoming,
      declineIncoming,
      developmentTools,
    };
  }, [
    service,
    currentUserId,
    state,
    refreshStatus,
    setStatus,
    refreshIncoming,
    refreshFriends,
    acceptIncoming,
    declineIncoming,
    developmentTools,
  ]);

  return (
    <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>
  );
}

export function useFriends(): FriendsContextValue {
  const context = useContext(FriendsContext);
  if (!context) {
    throw new Error("useFriends must be used inside FriendsProvider.");
  }
  return context;
}
