"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Send } from "lucide-react";
import Link from "next/link";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/browser";
import { Avatar } from "@/app/components/avatar";
import {
  measureClientOperation,
  recordOptimisticFeedback,
  recordRouteContentStage,
} from "./performance-metrics";

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  deliveryStatus?: "sending" | "sent" | "failed";
};

type RealtimeStatus = "connecting" | "connected" | "reconnecting";

function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    const existing = byId.get(message.id);
    byId.set(message.id, {
      ...message,
      deliveryStatus: message.deliveryStatus ?? existing?.deliveryStatus,
    });
  }
  return [...byId.values()].sort((left, right) =>
    left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id));
}

function measureMessagingStage(stage: string, durationMs: number, details?: string) {
  performance.measure(`campusly:messages:${stage}`, {
    start: Math.max(0, performance.now() - durationMs),
    end: performance.now(),
    detail: {
      durationMs: Math.round(durationMs * 100) / 100,
      details,
    },
  });
  if (process.env.NODE_ENV === "development") {
    console.debug(`[messaging:${stage}] ${durationMs.toFixed(1)}ms${details ? ` (${details})` : ""}`);
  }
}

function getMessagingTime() {
  return performance.now();
}

export type MessageParticipant = {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  last_read_at: string | null;
};

export interface MessagesThreadProps {
  conversationId: string;
  currentUserId: string;
  initialMessages: Message[];
  participants: MessageParticipant[];
  group: boolean;
}

export function MessagesThread({
  conversationId,
  currentUserId,
  initialMessages,
  participants,
  group,
}: Readonly<MessagesThreadProps>) {
  const [messages, setMessages] = useState(initialMessages);
  const messagesRef = useRef(initialMessages);
  const [readAtByUser, setReadAtByUser] = useState(
    Object.fromEntries(participants.map((participant) => [participant.id, participant.last_read_at])),
  );
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(initialMessages.length === 100);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("connecting");
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const shouldStickToLatestRef = useRef(true);
  const sendingIdsRef = useRef(new Set<string>());
  const activeConversationRef = useRef<string | null>(conversationId);
  const typingChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimersRef = useRef(new Map<string, number>());
  const typingStopTimerRef = useRef<number | null>(null);
  const typingActiveRef = useRef(false);

  useEffect(() => {
    recordRouteContentStage("message-thread", "first-content", "message-history");
    recordRouteContentStage("message-thread", "primary-complete", "message-history");
  }, [conversationId, initialMessages.length]);

  const updateMessages = useCallback((update: (current: Message[]) => Message[]) => {
    const next = update(messagesRef.current);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  useEffect(() => {
    let active = true;
    activeConversationRef.current = conversationId;
    const typingTimers = typingTimersRef.current;
    let syncPromise: Promise<void> | null = null;
    const subscriptionStartedAt = performance.now();
    const client = createClient();
    const addIncomingMessages = (incoming: Message[]) => {
      const currentIds = new Set(messagesRef.current.map((message) => message.id));
      const newMessages = incoming.filter((message) => !currentIds.has(message.id));
      const persistedMessages = incoming.map((message) => ({
        ...message,
        deliveryStatus: message.sender_id === currentUserId ? "sent" as const : undefined,
      }));
      if (incoming.length) updateMessages((current) => mergeMessages(current, persistedMessages));
      if (newMessages.some((message) => message.sender_id !== currentUserId)) {
        if (shouldStickToLatestRef.current) {
          requestAnimationFrame(() => endRef.current?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            block: "end",
          }));
        }
        return true;
      }
      return false;
    };
    const markRead = async () => {
      try {
        const [membershipResult, notificationResult] = await Promise.all([
          measureClientOperation(
            "message-thread",
            "mark_last_read",
            () => client
              .from("conversation_members")
              .update({ last_read_at: new Date().toISOString() })
              .eq("conversation_id", conversationId)
              .eq("user_id", currentUserId),
            (result) => Boolean(result.error),
          ),
          measureClientOperation(
            "message-thread",
            "mark_notifications_read",
            () => client.rpc("mark_conversation_messages_read", { p_conversation_id: conversationId }),
            (result) => Boolean(result.error),
          ),
        ]);
        if (active && membershipResult.error) {
          setError(`Could not update read status: ${membershipResult.error.message}`);
        } else if (active && notificationResult.error) {
          setError(`Could not clear message notifications: ${notificationResult.error.message}`);
        }
      } catch (readError: unknown) {
        if (active) {
          setError(readError instanceof Error ? readError.message : "Could not mark this conversation as read.");
        }
      }
    };
    const syncMessages = async () => {
      if (!active) return;
      if (syncPromise) return syncPromise;
      syncPromise = (async () => {
        const syncStartedAt = performance.now();
        try {
          const latestMessage = [...messagesRef.current]
            .reverse()
            .find((message) => message.deliveryStatus !== "sending" && message.deliveryStatus !== "failed");
          let cursor = latestMessage;
          let hasNewIncoming = false;
          let rowsSynced = 0;
          let hasMore = true;
          while (active && hasMore) {
            let query = client
              .from("messages")
              .select("id, conversation_id, sender_id, content, created_at")
              .eq("conversation_id", conversationId);
            if (cursor) {
              query = query.or(
                `created_at.gt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.gt.${cursor.id})`,
              );
            }
            const { data, error: fetchError } = await measureClientOperation(
              "message-thread",
              "sync_messages",
              () => query
                .order("created_at", { ascending: Boolean(cursor) })
                .order("id", { ascending: Boolean(cursor) })
                .limit(100),
              (result) => Boolean(result.error),
            );
            if (!active) return;
            if (fetchError) {
              setSyncError(`Could not sync new messages: ${fetchError.message}`);
              return;
            }
            const batch = cursor ? data ?? [] : [...(data ?? [])].reverse();
            if (batch.length === 0) break;
            hasNewIncoming = addIncomingMessages(batch) || hasNewIncoming;
            rowsSynced += batch.length;
            cursor = batch[batch.length - 1];
            hasMore = batch.length === 100;
          }
          setSyncError("");
          measureMessagingStage("sync", performance.now() - syncStartedAt, `${rowsSynced} rows`);
          if (hasNewIncoming) await markRead();
        } catch (syncFailure: unknown) {
          if (active) {
            setSyncError(syncFailure instanceof Error
              ? `Could not sync new messages: ${syncFailure.message}`
              : "Could not sync new messages.");
          }
        } finally {
          syncPromise = null;
        }
      })();
      return syncPromise;
    };
    const channel = client
      .channel(`messages:${conversationId}`, { config: { private: true } })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const eventStartedAt = performance.now();
          const message = payload.new as Message;
          if (addIncomingMessages([message]) && active) void markRead();
          measureMessagingStage("realtime-event", performance.now() - eventStartedAt);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversation_members",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const member = payload.new as { user_id: string; last_read_at: string | null };
          setReadAtByUser((current) => ({ ...current, [member.user_id]: member.last_read_at }));
        },
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const userId = payload?.userId;
        if (typeof userId !== "string" || userId === currentUserId) return;
        const isTyping = payload?.isTyping === true;
        const existingTimer = typingTimers.get(userId);
        if (existingTimer) window.clearTimeout(existingTimer);
        setTypingUserIds((current) => {
          if (isTyping) return current.includes(userId) ? current : [...current, userId];
          return current.filter((id) => id !== userId);
        });
        if (isTyping) {
          typingTimers.set(userId, window.setTimeout(() => {
            typingTimers.delete(userId);
            setTypingUserIds((current) => current.filter((id) => id !== userId));
          }, 3000));
        } else {
          typingTimers.delete(userId);
        }
      })
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
          typingChannelRef.current = channel;
          measureMessagingStage("subscription-ready", performance.now() - subscriptionStartedAt);
          void syncMessages();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setRealtimeStatus("reconnecting");
        }
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void syncMessages();
    };
    const handleOnline = () => void syncMessages();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    void markRead();

    return () => {
      active = false;
      activeConversationRef.current = null;
      typingChannelRef.current = null;
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
      for (const timer of typingTimers.values()) window.clearTimeout(timer);
      typingTimers.clear();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      void client.removeChannel(channel);
    };
  }, [conversationId, currentUserId, updateMessages]);

  useEffect(() => {
    if (!shouldStickToLatestRef.current) return;
    endRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "end",
    });
  }, [messages]);

  useEffect(() => {
    requestAnimationFrame(() => {
      endRef.current?.scrollIntoView({ block: "end" });
      shouldStickToLatestRef.current = true;
    });
  }, []);

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell[data-route='message-thread']");
    const viewport = window.visualViewport;
    if (!shell) return;
    const updateViewport = () => {
      const height = viewport?.height ?? window.innerHeight;
      shell.style.setProperty("--message-visible-height", `${height}px`);
      shell.toggleAttribute("data-keyboard-open", Boolean(viewport && window.innerHeight - viewport.height > 120));
      if (shouldStickToLatestRef.current) {
        requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));
      }
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    return () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
      shell.style.removeProperty("--message-visible-height");
      shell.removeAttribute("data-keyboard-open");
    };
  }, []);

  function resizeInput() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }

  function broadcastTyping(isTyping: boolean) {
    const channel = typingChannelRef.current;
    if (!channel) return;
    typingActiveRef.current = isTyping;
    void channel.send({
      type: "broadcast",
      event: "typing",
      payload: { userId: currentUserId, isTyping },
    }).then((result) => {
      if (result !== "ok" && process.env.NODE_ENV === "development") {
        console.debug("[messaging:typing] Signal was not delivered.");
      }
    }).catch((typingError: unknown) => {
      if (process.env.NODE_ENV === "development") {
        console.debug("[messaging:typing] Signal failed.", typingError);
      }
    });
  }

  function updateTyping(contentValue: string) {
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    if (!contentValue.trim()) {
      if (typingActiveRef.current) broadcastTyping(false);
      return;
    }
    if (!typingActiveRef.current) broadcastTyping(true);
    typingStopTimerRef.current = window.setTimeout(() => {
      if (typingActiveRef.current) broadcastTyping(false);
      typingStopTimerRef.current = null;
    }, 1400);
  }

  async function loadOlderMessages() {
    if (loadingOlder || !hasOlderMessages) return;
    const oldestMessage = messagesRef.current.find((message) =>
      message.deliveryStatus !== "sending" && message.deliveryStatus !== "failed");
    if (!oldestMessage) return;
    const stream = streamRef.current;
    const previousHeight = stream?.scrollHeight ?? 0;
    shouldStickToLatestRef.current = false;
    setLoadingOlder(true);
    setSyncError("");
    try {
      const { data, error: fetchError } = await measureClientOperation(
        "message-thread",
        "load_older_messages",
        () => createClient()
          .from("messages")
          .select("id, conversation_id, sender_id, content, created_at")
          .eq("conversation_id", conversationId)
          .or(`created_at.lt.${oldestMessage.created_at},and(created_at.eq.${oldestMessage.created_at},id.lt.${oldestMessage.id})`)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(100),
        (result) => Boolean(result.error),
      );
      if (fetchError) throw new Error(`Could not load earlier messages: ${fetchError.message}`);
      const olderMessages = [...(data ?? [])].reverse();
      updateMessages((current) => mergeMessages(current, olderMessages));
      setHasOlderMessages(olderMessages.length === 100);
      requestAnimationFrame(() => {
        if (stream) stream.scrollTop += stream.scrollHeight - previousHeight;
      });
    } catch (fetchFailure: unknown) {
      setSyncError(fetchFailure instanceof Error ? fetchFailure.message : "Could not load earlier messages.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function sendMessage(message: Message) {
    if (sendingIdsRef.current.has(message.id)) return;
    const targetConversationId = conversationId;
    sendingIdsRef.current.add(message.id);
    updateMessages((current) => current.map((item) =>
      item.id === message.id ? { ...item, deliveryStatus: "sending" } : item));
    setError("");
    const sendStartedAt = getMessagingTime();
    try {
      const client = createClient();
      const { data, error: insertError } = await measureClientOperation(
        "messages",
        "send_insert",
        () => client
          .from("messages")
          .insert({
            id: message.id,
            conversation_id: targetConversationId,
            sender_id: currentUserId,
            content: message.content,
          })
          .select("id, conversation_id, sender_id, content, created_at")
          .single(),
        (result) => Boolean(result.error),
      );
      let persisted = data;
      if (insertError) {
        const { data: existingMessage, error: lookupError } = await measureClientOperation(
          "messages",
          "send_reconcile_lookup",
          () => client
            .from("messages")
            .select("id, conversation_id, sender_id, content, created_at")
            .eq("id", message.id)
            .eq("conversation_id", targetConversationId)
            .maybeSingle(),
          (result) => Boolean(result.error),
        );
        if (lookupError || !existingMessage) {
          throw new Error(`Could not send this message: ${insertError.message}`);
        }
        persisted = existingMessage;
      }
      if (!persisted) throw new Error("The message was not confirmed as saved. Retry to check its status.");
      if (activeConversationRef.current === targetConversationId) {
        updateMessages((current) => mergeMessages(current, [{
          ...persisted,
          deliveryStatus: "sent",
        }]));
      }
      measureMessagingStage("persistence", getMessagingTime() - sendStartedAt);
    } catch (sendError: unknown) {
      const currentMessage = activeConversationRef.current === targetConversationId
        ? messagesRef.current.find((item) => item.id === message.id)
        : undefined;
      const reconciled = currentMessage?.deliveryStatus === "sent";
      if (!reconciled && activeConversationRef.current === targetConversationId) {
        updateMessages((current) => current.map((item) =>
          item.id === message.id ? { ...item, deliveryStatus: "failed" } : item));
        setError(sendError instanceof Error ? sendError.message : "Could not send this message.");
      }
    } finally {
      sendingIdsRef.current.delete(message.id);
    }
  }

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextContent = content.trim();
    if (!nextContent) return;
    setSyncError("");
    const localFeedbackStartedAt = getMessagingTime();
    const optimisticMessage: Message = {
      id: crypto.randomUUID(),
      conversation_id: conversationId,
      sender_id: currentUserId,
      content: nextContent,
      created_at: new Date().toISOString(),
      deliveryStatus: "sending",
    };
    shouldStickToLatestRef.current = true;
    if (typingActiveRef.current) broadcastTyping(false);
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    updateMessages((current) => mergeMessages(current, [optimisticMessage]));
    recordOptimisticFeedback("messages.send");
    setContent("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    requestAnimationFrame(() => requestAnimationFrame(() =>
      measureMessagingStage("local-feedback", getMessagingTime() - localFeedbackStartedAt)));
    void sendMessage(optimisticMessage);
  }

  const onStreamScroll = () => {
    const stream = streamRef.current;
    if (!stream) return;
    shouldStickToLatestRef.current = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 100;
  };

  const receipts = participants.filter((participant) => participant.id !== currentUserId);
  const otherReadAt = receipts.reduce<string | null>((latest, participant) => {
    const readAt = readAtByUser[participant.id];
    return readAt && (!latest || readAt > latest) ? readAt : latest;
  }, null);
  const directParticipant = participants.find((participant) => participant.id !== currentUserId);
  const typingNames = typingUserIds
    .map((userId) => participants.find((participant) => participant.id === userId)?.full_name)
    .filter((name): name is string => Boolean(name));
  const typingLabel = typingNames.length === 1
    ? `${typingNames[0]} is typing`
    : typingNames.length > 1
      ? `${typingNames.slice(0, 2).join(" and ")} are typing`
      : "";

  return (
    <section className="messages-thread">
      <header className="messages-thread-header">
        <Link className="back-link" href="/messages"><ArrowLeft size={16} /> Inbox</Link>
        {!group && directParticipant && (
          <Avatar name={directParticipant.full_name} src={directParticipant.avatar_url} size="small" />
        )}
        <div>
          <strong>{group ? "Group conversation" : directParticipant?.full_name ?? "Conversation"}</strong>
          <small>{receipts.map((participant) => `@${participant.username}`).join(", ")}</small>
        </div>
      </header>
      {realtimeStatus !== "connected" && (
        <p className="inline-status" role="status">
          {realtimeStatus === "connecting"
            ? "Connecting to live messages…"
            : "Reconnecting. Checking for new messages automatically…"}
        </p>
      )}
      <div className="messages-stream" ref={streamRef} onScroll={onStreamScroll} aria-live="polite">
        {hasOlderMessages && (
          <button className="messages-load-older" type="button" onClick={() => void loadOlderMessages()} disabled={loadingOlder}>
            {loadingOlder ? "Loading earlier messages…" : "Load earlier messages"}
          </button>
        )}
        {messages.length === 0 ? (
          <p className="ecosystem-empty">This conversation is new. Say hello when you’re ready.</p>
        ) : messages.map((message) => {
          const sender = participants.find((participant) => participant.id === message.sender_id);
          const read = message.sender_id === currentUserId
            && otherReadAt !== null
            && otherReadAt >= message.created_at;
          return (
            <article className={`message-bubble${message.sender_id === currentUserId ? " message-own" : ""}`} key={message.id}>
              {group && message.sender_id !== currentUserId && <small>{sender?.full_name ?? "Student"}</small>}
              <p>{message.content}</p>
              <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
              {message.sender_id === currentUserId && message.deliveryStatus && (
                <span className={`message-delivery message-delivery-${message.deliveryStatus}`} role="status">
                  {message.deliveryStatus === "sending" ? "Sending…" : message.deliveryStatus === "failed" ? "Not sent" : "Sent"}
                </span>
              )}
              {message.deliveryStatus === "failed" && (
                <button className="message-retry" type="button" onClick={() => void sendMessage(message)}>
                  Retry
                </button>
              )}
              {read && <span className="message-read-receipt">Seen</span>}
            </article>
          );
        })}
        <div ref={endRef} />
      </div>
      {typingLabel ? (
        <p className="message-typing-indicator" role="status" aria-live="polite">
          <span className="message-typing-dots" aria-hidden="true"><i /><i /><i /></span>
          {typingLabel}
        </p>
      ) : <div className="message-typing-spacer" aria-hidden="true" />}
      {syncError && <p className="form-message form-error" role="alert">{syncError}</p>}
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      <form className="message-compose" onSubmit={submitMessage}>
        <label className="visually-hidden" htmlFor="message-content">Write a message</label>
        <textarea
          ref={textareaRef}
          id="message-content"
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            resizeInput();
            updateTyping(event.target.value);
          }}
          onBlur={() => updateTyping("")}
          maxLength={4000}
          rows={1}
          placeholder="Write a message…"
          required
        />
        <button className="button button-signal" type="submit" disabled={!content.trim()} aria-label="Send message">
          <Send size={16} /> Send
        </button>
      </form>
    </section>
  );
}
