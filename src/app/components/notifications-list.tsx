"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import type { Database } from "@/lib/supabase/database.types";
import { Avatar } from "./avatar";
import { markNotificationsRead } from "../social-actions";

type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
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
  actors,
  conversationByMessageId,
}: {
  initialNotifications: NotificationRow[];
  actors: NotificationActor[];
  conversationByMessageId: Record<string, string>;
}) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const actorById = new Map(actors.map((actor) => [actor.id, actor]));
  const unreadIds = notifications.filter((notification) => !notification.is_read).map((notification) => notification.id);

  async function markAllRead() {
    if (pending || unreadIds.length === 0) return;
    setPending(true);
    setError("");
    try {
      const result = await markNotificationsRead(unreadIds);
      if (result.error) {
        setError(result.error);
      } else {
        setNotifications((current) => current.map((notification) => ({ ...notification, is_read: true })));
      }
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Notifications could not be marked as read.");
    } finally {
      setPending(false);
    }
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
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {notifications.map((notification) => {
        const actor = actorById.get(notification.actor_id);
        const conversationId = notification.message_id
          ? conversationByMessageId[notification.message_id]
          : undefined;
        const href = conversationId
          ? `/messages/${conversationId}`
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
