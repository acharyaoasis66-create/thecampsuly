import { Suspense } from "react";
import { AppShell } from "@/app/components/app-shell";
import { NotificationsList } from "@/app/components/notifications-list";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { measureServerOperation } from "@/lib/performance/server";
import type { Database } from "@/lib/supabase/database.types";

type NotificationRow = Pick<
  Database["public"]["Tables"]["notifications"]["Row"],
  "id" | "actor_id" | "notification_type" | "post_id" | "comment_id" | "message_id" | "is_read" | "created_at"
>;

function loadNotifications(supabase: Awaited<ReturnType<typeof getAuthenticatedAppContext>>["supabase"]) {
  return measureServerOperation(
    "notifications",
    "notifications.latest",
    "sequential",
    () => supabase
      .from("notifications")
      .select("id, actor_id, notification_type, post_id, comment_id, message_id, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    (result) => Boolean(result.error),
  ).then(({ data, error }) => {
    if (error) throw new Error(`Could not load notifications: ${error.message}`);
    return data;
  });
}

async function NotificationEntries({
  notificationsPromise,
}: {
  notificationsPromise: Promise<NotificationRow[]>;
}) {
  const notifications = await notificationsPromise;
  return <NotificationsList initialNotifications={notifications} />;
}

export default async function NotificationsPage() {
  const { supabase, profile } = await getAuthenticatedAppContext();
  const notificationsPromise = loadNotifications(supabase);

  return (
    <AppShell profile={profile} active="notifications">
      <header className="feed-header notification-header">
        <div>
          <p className="eyebrow"><span className="eyebrow-mark" /> YOUR COMMUNITY</p>
          <h1>Your recent<br /><em>activity.</em></h1>
          <p className="notification-intro">The little moments that keep your campus connected.</p>
        </div>
        <span className="feed-edition">ACTIVITY<br />JUST FOR YOU</span>
      </header>
      <Suspense fallback={<div className="notifications-list" aria-busy="true"><p className="visually-hidden" role="status">Loading notifications</p></div>}>
        <NotificationEntries notificationsPromise={notificationsPromise} />
      </Suspense>
    </AppShell>
  );
}
