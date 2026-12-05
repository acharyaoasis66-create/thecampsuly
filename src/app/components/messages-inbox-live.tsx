"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, MessageCircle, Pin, UsersRound } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { pinConversation } from "@/app/ecosystem-actions";

type InboxMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

export type InboxConversation = {
  id: string;
  conversation_type: string;
  name: string;
  usernames: string[];
  lastMessage: InboxMessage | undefined;
  pinned: boolean;
  lastReadAt: string | null;
  unreadCount: number;
};

function sortConversations(conversations: InboxConversation[]) {
  return [...conversations].sort((left, right) =>
    Number(right.pinned) - Number(left.pinned)
    || (right.lastMessage?.created_at ?? "").localeCompare(left.lastMessage?.created_at ?? "")
    || (right.lastMessage?.id ?? "").localeCompare(left.lastMessage?.id ?? ""));
}

export function MessagesInboxLive({
  initialConversations,
  currentUserId,
  query,
}: {
  initialConversations: InboxConversation[];
  currentUserId: string;
  query: string;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [status, setStatus] = useState<"connecting" | "connected" | "reconnecting">("connecting");
  const [syncError, setSyncError] = useState("");

  const updatePreview = useCallback((message: InboxMessage, incrementUnread: boolean) => {
    setConversations((current) => sortConversations(current.map((conversation) => {
      if (conversation.id !== message.conversation_id) return conversation;
      const lastMessage = conversation.lastMessage;
      const isNewer = !lastMessage || message.created_at > lastMessage.created_at
        || (message.created_at === lastMessage.created_at && message.id > lastMessage.id);
      return {
        ...conversation,
        lastMessage: isNewer ? message : lastMessage,
        unreadCount: incrementUnread && message.sender_id !== currentUserId
          && (!conversation.lastReadAt || message.created_at > conversation.lastReadAt)
          ? conversation.unreadCount + 1
          : conversation.unreadCount,
      };
    })));
  }, [currentUserId]);

  useEffect(() => {
    if (initialConversations.length === 0) return;
    let active = true;
    let syncPromise: Promise<void> | null = null;
    const conversationIds = initialConversations.map((conversation) => conversation.id);
    const knownMessageIds = new Set(
      initialConversations.flatMap((conversation) => conversation.lastMessage ? [conversation.lastMessage.id] : []),
    );
    const client = createClient();
    const syncInbox = async () => {
      if (!active || syncPromise) return syncPromise;
      syncPromise = (async () => {
        try {
          const [messagesResult, unreadResult] = await Promise.all([
            client.from("messages")
              .select("id, conversation_id, sender_id, content, created_at")
              .in("conversation_id", conversationIds)
              .order("created_at", { ascending: false })
              .order("id", { ascending: false })
              .limit(200),
            client.rpc("get_unread_message_counts"),
          ]);
          if (!active) return;
          if (messagesResult.error) throw new Error(`Could not sync inbox previews: ${messagesResult.error.message}`);
          if (unreadResult.error) throw new Error(`Could not sync unread messages: ${unreadResult.error.message}`);
          const latestByConversation = new Map<string, InboxMessage>();
          for (const message of messagesResult.data) {
            knownMessageIds.add(message.id);
            if (!latestByConversation.has(message.conversation_id)) {
              latestByConversation.set(message.conversation_id, message);
            }
          }
          const unreadByConversation = new Map(
            unreadResult.data.map((item) => [item.conversation_id, item.unread_count]),
          );
          setConversations((current) => sortConversations(current.map((conversation) => ({
            ...conversation,
            lastMessage: latestByConversation.get(conversation.id) ?? conversation.lastMessage,
            unreadCount: unreadByConversation.get(conversation.id) ?? 0,
          }))));
          setSyncError("");
        } catch (syncFailure: unknown) {
          if (active) {
            setSyncError(syncFailure instanceof Error ? syncFailure.message : "Could not sync your inbox.");
          }
        } finally {
          syncPromise = null;
        }
      })();
      return syncPromise;
    };
    const channel = client
      .channel(`messages-inbox:${currentUserId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "messages",
      }, (payload) => {
        const message = payload.new as InboxMessage;
        if (knownMessageIds.has(message.id)) return;
        knownMessageIds.add(message.id);
        updatePreview(message, true);
      })
      .subscribe((nextStatus) => {
        if (!active) return;
        if (nextStatus === "SUBSCRIBED") {
          setStatus("connected");
          void syncInbox();
        } else if (nextStatus === "CHANNEL_ERROR" || nextStatus === "TIMED_OUT" || nextStatus === "CLOSED") {
          setStatus("reconnecting");
        }
      });
    const handleOnline = () => void syncInbox();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void syncInbox();
    };
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      void client.removeChannel(channel);
    };
  }, [currentUserId, initialConversations, updatePreview]);

  const visibleConversations = conversations.filter((conversation) => {
    if (!query) return true;
    return `${conversation.name} ${conversation.usernames.join(" ")} ${conversation.lastMessage?.content ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase());
  });

  return (
    <>
      {status !== "connected" && (
        <p className="inline-status" role="status">
          {status === "connecting" ? "Connecting to live inbox…" : "Reconnecting. Your inbox will catch up automatically…"}
        </p>
      )}
      {syncError && <p className="form-message form-error" role="alert">{syncError}</p>}
      {visibleConversations.length === 0 ? (
        <div className="ecosystem-empty">
          <MessageCircle size={24} />
          <h3>{query ? "No matching conversations" : "Your inbox is quiet"}</h3>
          <p>{query ? "Try another name or message." : "Start a direct message or create a group to begin."}</p>
        </div>
      ) : (
        <div className="conversation-list">
          {visibleConversations.map((conversation) => (
            <article className="conversation-row" key={conversation.id}>
              <Link className="conversation-main" href={`/messages/${conversation.id}`}>
                <span className="conversation-mark">
                  {conversation.conversation_type === "group" ? <UsersRound size={18} /> : <MessageCircle size={18} />}
                </span>
                <span className="conversation-copy">
                  <strong>{conversation.name}</strong>
                  <small>{conversation.usernames.map((username) => `@${username}`).join(", ")}</small>
                  <span>{conversation.lastMessage?.content ?? "No messages yet"}</span>
                </span>
                <span
                  className={`conversation-unread-count${conversation.unreadCount ? " has-unread" : ""}`}
                  aria-label={conversation.unreadCount ? `${conversation.unreadCount} unread messages` : undefined}
                >
                  {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount || ""}
                </span>
                <time>{conversation.lastMessage ? new Date(conversation.lastMessage.created_at).toLocaleDateString() : ""}</time>
                <ArrowUpRight size={15} />
              </Link>
              <form action={pinConversation}>
                <input type="hidden" name="conversationId" value={conversation.id} />
                <input type="hidden" name="isPinned" value={String(conversation.pinned)} />
                <button className={`conversation-pin${conversation.pinned ? " is-pinned" : ""}`} type="submit" aria-label={conversation.pinned ? "Unpin conversation" : "Pin conversation"}>
                  <Pin size={14} />
                </button>
              </form>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
