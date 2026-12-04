"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Send } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import {
  markConversationRead,
  sendConversationMessage,
} from "@/app/ecosystem-actions";

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

type RealtimeStatus = "connecting" | "connected" | "reconnecting";

function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((left, right) =>
    left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id));
}

export type MessageParticipant = {
  id: string;
  username: string;
  full_name: string;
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
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("connecting");
  const [content, setContent] = useState("");
  const [isSending, setIsSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const updateMessages = useCallback((update: (current: Message[]) => Message[]) => {
    const next = update(messagesRef.current);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  useEffect(() => {
    let active = true;
    let syncInProgress = false;
    const client = createClient();
    const addIncomingMessages = (incoming: Message[]) => {
      const currentIds = new Set(messagesRef.current.map((message) => message.id));
      const newMessages = incoming.filter((message) => !currentIds.has(message.id));
      if (newMessages.length) {
        updateMessages((current) => mergeMessages(current, newMessages));
      }
      return newMessages.some((message) => message.sender_id !== currentUserId);
    };
    const markRead = async () => {
      try {
        const result = await markConversationRead(conversationId);
        if (active && result.error) setError(result.error);
      } catch (readError: unknown) {
        if (active) {
          setError(readError instanceof Error ? readError.message : "Could not mark this conversation as read.");
        }
      }
    };
    const syncMessages = async () => {
      if (!active || syncInProgress) return;
      syncInProgress = true;
      try {
        const latestMessage = [...messagesRef.current]
          .reverse()
          .find((message) => !message.id.startsWith("optimistic-"));
        const query = client
          .from("messages")
          .select("id, conversation_id, sender_id, content, created_at")
          .eq("conversation_id", conversationId);
        const { data, error: fetchError } = latestMessage
          ? await query
            .gte("created_at", latestMessage.created_at)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .limit(100)
          : await query
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(100);
        if (!active) return;
        if (fetchError) {
          setSyncError(`Could not sync new messages: ${fetchError.message}`);
          return;
        }
        const newMessages = latestMessage ? data ?? [] : [...(data ?? [])].reverse();
        const hasNewIncoming = addIncomingMessages(newMessages);
        setSyncError("");
        if (hasNewIncoming) await markRead();
      } catch (syncFailure: unknown) {
        if (active) {
          setSyncError(syncFailure instanceof Error
            ? `Could not sync new messages: ${syncFailure.message}`
            : "Could not sync new messages.");
        }
      } finally {
        syncInProgress = false;
      }
    };
    const channel = client
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const message = payload.new as Message;
          if (addIncomingMessages([message]) && active) void markRead();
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
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
          void syncMessages();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setRealtimeStatus("reconnecting");
        }
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void syncMessages();
    };
    const handleOnline = () => void syncMessages();
    const catchUpInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") void syncMessages();
    }, 15000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    void syncMessages();
    void markRead();

    return () => {
      active = false;
      window.clearInterval(catchUpInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      void client.removeChannel(channel);
    };
  }, [conversationId, currentUserId, updateMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) return;
    const nextContent = content.trim();
    if (!nextContent) return;
    setError("");
    setSyncError("");
    const optimisticId = `optimistic-${Date.now()}`;
    updateMessages((current) => [...current, {
      id: optimisticId,
      conversation_id: conversationId,
      sender_id: currentUserId,
      content: nextContent,
      created_at: new Date().toISOString(),
    }]);
    setContent("");
    setIsSending(true);

    void sendConversationMessage(conversationId, nextContent).then((result) => {
      if ("error" in result) {
        updateMessages((current) => current.filter((message) => message.id !== optimisticId));
        setContent((current) => current || nextContent);
        setError(result.error);
        return;
      }
      updateMessages((current) => {
        const withoutOptimistic = current.filter((message) => message.id !== optimisticId);
        return mergeMessages(withoutOptimistic, [result.message]);
      });
    }).catch((sendError: unknown) => {
      updateMessages((current) => current.filter((message) => message.id !== optimisticId));
      setContent((current) => current || nextContent);
      setError(sendError instanceof Error ? sendError.message : "Could not send this message.");
    }).finally(() => setIsSending(false));
  }

  const receipts = participants.filter((participant) => participant.id !== currentUserId);
  const otherReadAt = receipts.reduce<string | null>((latest, participant) => {
    const readAt = readAtByUser[participant.id];
    return readAt && (!latest || readAt > latest) ? readAt : latest;
  }, null);
  const directParticipant = participants.find((participant) => participant.id !== currentUserId);

  return (
    <section className="messages-thread">
      <header className="messages-thread-header">
        <Link className="back-link" href="/messages"><ArrowLeft size={16} /> Inbox</Link>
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
      <div className="messages-stream" aria-live="polite">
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
              {read && <span className="message-read-receipt">Seen</span>}
            </article>
          );
        })}
        <div ref={endRef} />
      </div>
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {syncError && <p className="form-message form-error" role="alert">{syncError}</p>}
      <form className="message-compose" onSubmit={submitMessage}>
        <label className="visually-hidden" htmlFor="message-content">Write a message</label>
        <textarea
          id="message-content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={4000}
          rows={2}
          placeholder="Write a message…"
          required
        />
        <button className="button button-signal" type="submit" disabled={isSending || !content.trim()}>
          <Send size={16} /> {isSending ? "Sending…" : "Send"}
        </button>
      </form>
    </section>
  );
}
