import { AppShell } from "@/app/components/app-shell";
import { NotificationsList } from "@/app/components/notifications-list";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

export default async function NotificationsPage() {
  const { supabase, profile } = await getAuthenticatedAppContext();
  const { data: notifications, error: notificationsError } = await supabase
    .from("notifications")
    .select("id, actor_id, recipient_id, notification_type, post_id, comment_id, is_read, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (notificationsError) throw new Error(`Could not load notifications: ${notificationsError.message}`);

  const actorIds = [...new Set(notifications.map((notification) => notification.actor_id))];
  const { data: actors, error: actorsError } = actorIds.length > 0
    ? await supabase.from("profiles").select("id, username, full_name, avatar_url").in("id", actorIds)
    : { data: [], error: null };
  if (actorsError) throw new Error(`Could not load notification senders: ${actorsError.message}`);

  return (
    <AppShell profile={profile} active="notifications">
      <header className="feed-header notification-header">
        <div>
          <p className="eyebrow"><span className="eyebrow-mark" /> YOUR COMMUNITY</p>
          <h1>Your recent<br /><em>activity.</em></h1>
        </div>
        <span className="feed-edition">ACTIVITY<br />JUST FOR YOU</span>
      </header>
      <NotificationsList initialNotifications={notifications} actors={actors} />
    </AppShell>
  );
}
