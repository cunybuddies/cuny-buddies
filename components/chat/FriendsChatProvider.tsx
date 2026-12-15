"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { retryChatQuery } from "@/lib/chat/client";

export default function FriendsChatProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: retryChatQuery } },
  }));

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
