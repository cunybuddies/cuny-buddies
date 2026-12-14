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
import { apiFriendsService } from "@/lib/friends/api-service";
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
  // Bumped when the tab regains focus, so lists reload after another student
  // sends or accepts a request.
  revision: number;
}

interface FriendsState {
  service: FriendsService;
  statuses: Partial<Record<string, ConnectionStatus>>;
  incomingRequests: User[];
  friends: User[];
  unseenCount: number;
  ready: boolean;
  error: string | null;
  revision: number;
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
        revision: 0,
      };
}

const POLL_MS = 30_000;

export function FriendsProvider({
  children,
  service = apiFriendsService,
  currentUserId,
}: {
  children: ReactNode;
  service?: FriendsService;
  currentUserId: string;
}) {
  const [state, setState] = useState<FriendsState>(() => ({
    service,
    statuses: {},
    incomingRequests: [],
    friends: [],
    unseenCount: 0,
    ready: false,
    error: null,
    revision: 0,
  }));

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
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
            revision: 0,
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
            revision: 0,
          });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [service]);

  // Requests come from other students: check the badge every 30 seconds, and
  // reload statuses and lists when the tab regains focus.
  useEffect(() => {
    let active = true;
    const updateUnseen = () =>
      service
        .unseenCount()
        .then((unseenCount) => {
          if (active) setState((current) => ({ ...stateForService(current, service), unseenCount }));
        })
        .catch(() => {});
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      void updateUnseen();
      setState((current) => {
        const base = stateForService(current, service);
        return { ...base, statuses: {}, revision: base.revision + 1 };
      });
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void updateUnseen();
    }, POLL_MS);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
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
            revision: 0,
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
      revision: activeState.revision,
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
