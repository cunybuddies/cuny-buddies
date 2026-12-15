"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import {
  CHAT_POLL_MS,
  chatAccessDenied,
  conversationKey,
  getChatMessage,
  getChatPage,
  getChatSuggestions,
  isChatSuggestionList,
  mergeMessages,
  postChatMessage,
  readChatThrough,
  recentChatsKey,
  syncLatestMessages,
  unreadKey,
} from "@/lib/chat/client";
import { CHAT_MESSAGE_LIMIT, type ChatMessage, type ChatPage } from "@/lib/chat/model";
import { displayName, initials, type User } from "@/lib/types";

type Conversation = ChatPage & { latest: string | null; denied?: true };

const deniedConversation: Conversation = { messages: [], nextBefore: null, latest: null, denied: true };
const messageTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const isVisible = () => document.visibilityState === "visible";
const initiallyVisible = () => false;

function MessageText({ message, sender }: { message: ChatMessage; sender: string }) {
  return (
    <>
      <span className="sr-only">{sender}</span>
      <p className="text-sm whitespace-pre-wrap wrap-anywhere">{message.text}</p>
      <time dateTime={message.createdAt} className="mt-1 block text-xs text-muted">
        {messageTime.format(new Date(message.createdAt))}
      </time>
    </>
  );
}

export default function ConversationPanel({
  friend,
  userId,
  unread,
  messageId,
}: {
  friend: User;
  userId: string;
  unread: boolean;
  messageId: string | null;
}) {
  const friendId = friend.id;
  const client = useQueryClient();
  const key = useMemo(() => conversationKey(userId, friendId), [userId, friendId]);
  const visible = useSyncExternalStore(subscribeToVisibility, isVisible, initiallyVisible);
  const [draft, setDraft] = useState("");
  const [suggestionPreview, setSuggestionPreview] = useState<string | null>(null);
  const suggestionIndex = useRef(0);
  const insertedSuggestion = useRef<string | null>(null);
  const retry = useRef<{ text: string; retryKey: string } | null>(null);
  const readAttempt = useRef(0);
  const readThrough = useRef<string | null>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const scrollToBottom = useRef(true);
  const olderScrollHeight = useRef<number | null>(null);
  const linkedMessageElement = useRef<HTMLElement | null>(null);

  const conversation = useQuery<Conversation>({
    queryKey: key,
    queryFn: async ({ signal }) => {
      try {
        const previous = client.getQueryData<Conversation>(key);
        const latest = await syncLatestMessages(previous?.latest ?? null, (before) => getChatPage(friendId, before, signal));
        const cached = client.getQueryData<Conversation>(key);
        return {
          ...latest,
          messages: mergeMessages(cached?.messages ?? [], latest.messages),
          nextBefore: cached?.latest ? cached.nextBefore : latest.nextBefore,
        };
      } catch (error) {
        if (chatAccessDenied(error)) {
          client.removeQueries({ queryKey: [...key, "older"] });
          return deniedConversation;
        }
        throw error;
      }
    },
    refetchInterval: (query) => query.state.data?.denied ? false : CHAT_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: (query) => !query.state.data?.denied,
    refetchOnReconnect: (query) => !query.state.data?.denied,
  });

  const suggestion = useQuery({
    queryKey: [...key, "starters"],
    queryFn: ({ signal }) => getChatSuggestions(friendId, signal),
    enabled: false,
  });

  async function handleAccessError(error: Error) {
    if (!chatAccessDenied(error)) return;
    await client.cancelQueries({ queryKey: key });
    client.setQueryData(key, deniedConversation);
    client.removeQueries({ queryKey: [...key, "older"] });
    void client.invalidateQueries({ queryKey: unreadKey(userId) });
  }

  const send = useMutation({
    mutationFn: (input: { text: string; retryKey: string }) => postChatMessage(friendId, input),
    onSuccess: async (message) => {
      retry.current = null;
      setDraft("");
      setSuggestionPreview(null);
      scrollToBottom.current = true;
      client.setQueryData<Conversation>(key, (cached) => cached?.denied || !cached ? cached : {
        ...cached,
        messages: mergeMessages(cached.messages, [message]),
      });
      void client.invalidateQueries({ queryKey: key, exact: true });
      const recentChats = { queryKey: recentChatsKey(userId) };
      await client.cancelQueries(recentChats);
      void client.invalidateQueries(recentChats);
    },
    onError: handleAccessError,
  });

  const older = useMutation({
    mutationFn: (before: string) => client.fetchQuery({
      queryKey: [...key, "older", before],
      queryFn: ({ signal }) => getChatPage(friendId, before, signal),
    }),
    onSuccess: (page, before) => {
      olderScrollHeight.current = transcript.current?.scrollHeight ?? null;
      client.setQueryData<Conversation>(key, (cached) => {
        if (!cached || cached.denied || cached.nextBefore !== before) return cached;
        return { ...cached, messages: mergeMessages(cached.messages, page.messages), nextBefore: page.nextBefore };
      });
    },
    onError: handleAccessError,
  });

  useEffect(() => () => {
    void client.cancelQueries({ queryKey: [...key, "older"] });
  }, [client, key]);

  const { mutate: markRead, isPending: markingRead } = useMutation({
    mutationFn: (through: string) => readChatThrough(friendId, through),
    onSuccess: (_, through) => {
      readThrough.current = through;
      void client.invalidateQueries({ queryKey: unreadKey(userId) });
    },
    onError: handleAccessError,
  });

  const data = conversation.data;
  const refetchConversation = conversation.refetch;
  const denied = data?.denied;
  const messageInTranscript = data?.messages.some(({ id }) => id === messageId);
  const linkedMessage = useQuery({
    queryKey: [...key, "message", messageId],
    queryFn: ({ signal }) => messageId ? getChatMessage(friendId, messageId, signal) : null,
    enabled: Boolean(messageId && data && !denied && !messageInTranscript),
  });
  const separateMessage = messageInTranscript ? null : linkedMessage.data;
  const focusLinkedMessage = (element: HTMLElement | null) => { linkedMessageElement.current = element; };

  useEffect(() => {
    if (visible && unread && !denied) void refetchConversation({ cancelRefetch: false });
  }, [visible, unread, denied, refetchConversation]);

  const latest = data?.latest;
  const syncedAt = conversation.dataUpdatedAt;
  const { isFetchedAfterMount } = conversation;
  useEffect(() => {
    if (!visible || !latest || !isFetchedAfterMount || markingRead || conversation.isError || readAttempt.current === syncedAt) return;
    if (!unread && readThrough.current === latest) return;
    readAttempt.current = syncedAt;
    markRead(latest);
  }, [visible, latest, isFetchedAfterMount, markingRead, conversation.isError, syncedAt, unread, markRead]);

  useLayoutEffect(() => {
    const element = transcript.current;
    if (!element) return;
    if (olderScrollHeight.current !== null) {
      element.scrollTop += element.scrollHeight - olderScrollHeight.current;
      olderScrollHeight.current = null;
    } else if (scrollToBottom.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [data?.messages]);

  useLayoutEffect(() => {
    const element = linkedMessageElement.current;
    if (!messageId || !element) return;
    scrollToBottom.current = false;
    element.scrollIntoView({ block: "nearest" });
    element.focus({ preventScroll: true });
  }, [messageId, messageInTranscript, separateMessage]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!data || data.denied || !text || text.length > CHAT_MESSAGE_LIMIT || send.isPending) return;
    if (retry.current?.text !== text) retry.current = { text, retryKey: crypto.randomUUID() };
    send.mutate(retry.current);
  }

  function insertSuggestion(text: string) {
    insertedSuggestion.current = text;
    setDraft(text);
    setSuggestionPreview(null);
    composer.current?.focus();
  }

  async function nextSuggestion() {
    let options = suggestion.data;
    if (!isChatSuggestionList(options) || options.length === 0) {
      const result = await suggestion.refetch({ cancelRefetch: false });
      if (result.error) {
        await handleAccessError(result.error);
        return;
      }
      options = result.data;
    }
    const currentDraft = composer.current?.value;
    if (!isChatSuggestionList(options) || options.length === 0 || currentDraft === undefined) return;

    const next = options[suggestionIndex.current % options.length];
    suggestionIndex.current += 1;
    if (currentDraft.trim() && currentDraft !== insertedSuggestion.current) {
      setSuggestionPreview(next);
    } else {
      insertSuggestion(next);
    }
  }

  const name = displayName(friend);
  return (
    <section aria-label={`Chat with ${name}`} className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <Avatar initials={initials(friend)} size="sm" />
        <h2 className="min-w-0 flex-1 text-base font-semibold wrap-anywhere">{name}</h2>
        <Link href="/chat" scroll={false} className="rounded-sm text-sm font-medium text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand">
          Close chat
        </Link>
      </header>

      {data?.denied ? (
        <p role="alert" className="p-4 text-sm text-muted">This conversation is unavailable.</p>
      ) : (
        <>
          {separateMessage && (
            <div ref={focusLinkedMessage} tabIndex={-1} className="mx-4 mt-4 rounded-xl border-2 border-brand bg-brand-soft px-3 py-2 text-brand-soft-fg">
              <p className="mb-1 text-xs font-semibold">Linked message</p>
              <MessageText message={separateMessage} sender={separateMessage.senderId === userId ? "You" : name} />
            </div>
          )}
          {!messageInTranscript && linkedMessage.isError && (
            <p role="status" className="px-4 pt-4 text-sm text-muted">This message is unavailable.</p>
          )}
          <div
            ref={transcript}
            onScroll={(event) => {
              const element = event.currentTarget;
              scrollToBottom.current = element.scrollHeight - element.clientHeight - element.scrollTop < 64;
            }}
            className="flex h-80 flex-col gap-3 overflow-y-auto overscroll-contain p-4 sm:h-96"
          >
            {conversation.isPending && <p role="status" className="text-sm text-muted">Loading messages…</p>}
            {conversation.isError && (
              <div role="alert" className="text-sm text-red-800">
                {data ? "Could not refresh messages." : "Could not load messages."}{" "}
                <button type="button" className="font-semibold underline" onClick={() => void conversation.refetch()}>Try again</button>
              </div>
            )}
            {data?.nextBefore && (
              <Button
                type="button"
                variant="outline"
                className="self-center"
                disabled={older.isPending}
                onClick={() => { if (data.nextBefore) older.mutate(data.nextBefore); }}
              >
                {older.isPending ? "Loading…" : "Load older messages"}
              </Button>
            )}
            {older.isError && <p role="alert" className="text-center text-sm text-red-800">Could not load older messages. Try again.</p>}
            {data?.messages.length === 0 && <p className="text-sm text-muted">Start the conversation with a message.</p>}
            <ol className="grid gap-3" aria-label="Messages" aria-live="polite" aria-relevant="additions">
              {data?.messages.map((message) => {
                const mine = message.senderId === userId;
                const linked = message.id === messageId;
                return (
                  <li
                    key={message.id}
                    ref={linked ? focusLinkedMessage : undefined}
                    tabIndex={linked ? -1 : undefined}
                    className={`max-w-[90%] rounded-xl px-3 py-2 ${mine ? "justify-self-end bg-brand-soft text-brand-soft-fg" : "justify-self-start bg-bg"} ${linked ? "ring-2 ring-brand" : ""}`}
                  >
                    <MessageText message={message} sender={mine ? "You" : name} />
                  </li>
                );
              })}
            </ol>
          </div>

          <form onSubmit={submit} className="border-t border-border p-4">
            <label htmlFor="chat-message" className="sr-only">Message {name}</label>
            <textarea
              id="chat-message"
              ref={composer}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                if (send.isError) send.reset();
              }}
              rows={2}
              maxLength={CHAT_MESSAGE_LIMIT}
              readOnly={send.isPending}
              placeholder="Write a message"
              className="w-full resize-y rounded-xl border border-border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand"
            />
            {suggestion.isError && (
              <p role="alert" className="mt-2 text-sm text-red-800">Could not load a suggestion. Try again.</p>
            )}
            {suggestion.isSuccess && suggestion.data.length === 0 && (
              <p role="status" className="mt-2 text-sm text-muted">A suggestion is unavailable for this conversation.</p>
            )}
            {suggestionPreview && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg p-3">
                <p className="min-w-0 flex-1 text-sm wrap-anywhere" aria-live="polite">{suggestionPreview}</p>
                <button type="button" className="rounded-sm text-sm font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50" disabled={send.isPending} onClick={() => insertSuggestion(suggestionPreview)}>
                  Replace draft
                </button>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                className="mr-auto"
                disabled={!data || send.isPending || suggestion.isFetching}
                onClick={() => void nextSuggestion()}
              >
                {suggestion.isFetching ? "Loading suggestions…" : "Suggestions"}
              </Button>
              {send.isError && <p role="alert" className="mr-auto text-sm text-red-800">Could not send your message. Try again.</p>}
              <Button type="submit" disabled={!data || !draft.trim() || send.isPending}>
                {send.isPending ? "Sending…" : "Send"}
              </Button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
