"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { CHAT_POLL_MS, chatAccessDenied, getUnreadThreads, retryChatQuery, unreadKey } from "@/lib/chat/client";
import type { UnreadThread } from "@/lib/chat/model";

const UnreadChatContext = createContext<UnreadThread[] | undefined>(undefined);

function UnreadChatProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { data, error } = useQuery({
    queryKey: unreadKey(userId),
    queryFn: ({ signal }) => getUnreadThreads(signal),
    refetchInterval: (query) => chatAccessDenied(query.state.error) ? false : CHAT_POLL_MS,
    refetchIntervalInBackground: false,
  });

  return (
    <UnreadChatContext.Provider value={chatAccessDenied(error) ? undefined : data}>
      {children}
    </UnreadChatContext.Provider>
  );
}

export default function ChatProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: retryChatQuery } },
  }));

  return (
    <QueryClientProvider client={client}>
      <UnreadChatProvider userId={userId}>{children}</UnreadChatProvider>
    </QueryClientProvider>
  );
}

export function useUnreadChat() {
  return useContext(UnreadChatContext);
}
