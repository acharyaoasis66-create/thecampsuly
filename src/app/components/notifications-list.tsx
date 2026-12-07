"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/browser";
import { Avatar } from "./avatar";
import { measureClientOperation, recordOptimisticFeedback, recordRouteContentStage } from "./performance-metrics";
import { markNotificationsRead } from "../social-actions";

type NotificationRow = Pick<
  Database["public"]["Tables"]["notifications"]["Row"],
  "id" | "actor_id" | "notification_type" | "post_id" | "comment_id" | "message_id" | "is_read" | "created_at"
>;
type NotificationActor = {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
};

const descriptions: Record<string, string> = {
  follow: "started following you",
  like: "reacted to your note",
  comment: "commented on your note",
  reply: "replied to your comment",
  repost: "reposted your note",
  mention: "mentioned you",
  message: "sent you a message",
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" })
    .format(new Date(value));
}

export function NotificationsList({
  initialNotifications,
}: {
  initialNotifications: NotificationRow[];
}) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [actors, setActors] = useState<NotificationActor[]>([]);
  const [conversationByMessageId, setConversationByMessageId] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retryIds, setRetryIds] = useState<string[]>([]);
  const [enrichmentError, setEnrichmentError] = useState("");
  const [enrichmentAttempt, setEnrichmentAttempt] = useState(0);
  const actorById = new Map(actors.map((actor) => [actor.id, actor]));
  const unreadIds = notifications.filter((notification) => !notification.is_read).map((notification) => notification.id);
  const actorIds = useMemo(
    () => [...new Set(initialNotifications.map((notification) => notification.actor_id))],
    [initialNotifications],
  );
  const messageIds = useMemo(
    () => [...new Set(initialNotifications
      .map((notification) => notification.message_id)
      .filter((messageId): messageId is string => messageId !== null))],
    [initialNotifications],
  );

  useEffect(() => {
    recordRouteContentStage("notifications", "first-content", "notification-entries");
    recordRouteContentStage("notifications", "primary-complete", "notification-entries");
  }, [initialNotifications.length]);

  useEffect(() => {
    let active = true;
    const client = createClient();
    const loadEnrichment = async () => {
      setEnrichmentError("");
      try {
        const [actorsResult, messagesResult] = await Promise.all([
          actorIds.length > 0
            ? measureClientOperation(
              "notifications",
              "enrich_actors",
              () => client.from("profiles").select("id, username, full_name, avatar_url").in("id", actorIds),
              (result) => Boolean(result.error),
            )
            : Promise.resolve({ data: [], error: null }),
          messageIds.length > 0
            ? measureClientOperation(
              "notifications",
              "enrich_message_links",
              () => client.from("messages").select("id, conversation_id").in("id", messageIds),
              (result) => Boolean(result.error),
            )
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (actorsResult.error || messagesResult.error) {
          throw new Error("Notification details could not be loaded.");
        }
        if (!active) return;
        setActors(actorsResult.data);
        setConversationByMessageId(Object.fromEntries(
          messagesResult.data.map((message) => [message.id, message.conversation_id]),
        ));
      } catch {
        if (active) setEnrichmentError("Some notification details could not be loaded.");
      }
    };
    void loadEnrichment();
    return () => {
      active = false;
    };
  }, [actorIds, enrichmentAttempt, messageIds]);

  async function markRead(ids: string[]) {
    if (pending || ids.length === 0) return;
    const idsToMark = new Set(ids);
    const previousNotifications = notifications;
    recordOptimisticFeedback("notifications.mark-read");
    setNotifications((current) => current.map((notification) => (
      idsToMark.has(notification.id) ? { ...notification, is_read: true } : notification
    )));
    setPending(true);
    setError("");
    try {
      const result = await measureClientOperation(
        "notifications",
        "mark_read",
        () => markNotificationsRead(ids),
        (response) => Boolean(response.error),
      );
      if (result.error) {
        setNotifications(previousNotifications);
        setError(result.error);
        setRetryIds(ids);
      } else {
        setRetryIds([]);
      }
    } catch (actionError) {
      setNotifications(previousNotifications);
      setError(actionError instanceof Error ? actionError.message : "Notifications could not be marked as read.");
      setRetryIds(ids);
    } finally {
      setPending(false);
    }
  }

  function markAllRead() {
    void markRead(unreadIds);
  }

  if (notifications.length === 0) {
    return (
      <section className="notification-empty">
        <p className="empty-number">YOUR COMMUNITY</p>
        <h2>You&apos;re all caught up.</h2>
        <p>When someone follows, reacts, replies, or mentions you, you&apos;ll find it here.</p>
        <Link className="text-link" href="/explore">Find your people <ArrowUpRight size={14} /></Link>
      </section>
    );
  }

  return (
    <div className="notifications-list">
      <div className="notifications-toolbar">
        <p>{unreadIds.length ? `${unreadIds.length} unread` : "You’re all caught up."}</p>
        {unreadIds.length > 0 && (
          <button type="button" className="text-button" onClick={markAllRead} disabled={pending}>
            <Check size={14} /> {pending ? "Marking…" : "Mark shown read"}
          </button>
        )}
      </div>
      {error && (
        <p className="form-message form-error" role="alert">
          {error}
          {retryIds.length > 0 && (
            <button className="text-button" type="button" disabled={pending} onClick={() => void markRead(retryIds)}>
              Try again
            </button>
          )}
        </p>
      )}
      {enrichmentError && (
        <p className="form-message form-error" role="alert">
          {enrichmentError}{" "}
          <button className="text-button" type="button" onClick={() => setEnrichmentAttempt((attempt) => attempt + 1)}>
            Try again
          </button>
        </p>
      )}
      {notifications.map((notification) => {
        const actor = actorById.get(notification.actor_id);
        const conversationId = notification.message_id
          ? conversationByMessageId[notification.message_id]
          : undefined;
        const href = notification.message_id
          ? conversationId ? `/messages/${conversationId}` : "/messages"
          : notification.post_id
            ? `/post/${notification.post_id}`
            : actor
              ? `/profile/${actor.username}`
              : "/notifications";
        return (
          <Link className={`notification-row${notification.is_read ? "" : " notification-unread"}`} href={href} key={notification.id}>
            {actor ? <Avatar name={actor.full_name} src={actor.avatar_url} /> : <Avatar name="Student" src={null} />}
            <span className="notification-copy">
              <span><strong>{actor?.full_name ?? "A student"}</strong> {descriptions[notification.notification_type] ?? "shared an update"}</span>
              <small>{dateLabel(notification.created_at)}{notification.post_id ? " · View post" : ""}</small>
            </span>
            {!notification.is_read && <span className="notification-dot" aria-label="Unread" />}
          </Link>
        );
      })}
    </div>
  );
}
