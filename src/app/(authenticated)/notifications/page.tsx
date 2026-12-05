import { AppShell } from "@/app/components/app-shell";
import { NotificationsList } from "@/app/components/notifications-list";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

export default async function NotificationsPage() {
  const { supabase, profile } = await getAuthenticatedAppContext();
  const { data: notifications, error: notificationsError } = await supabase
    .from("notifications")
    .select("id, actor_id, recipient_id, notification_type, post_id, comment_id, message_id, is_read, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (notificationsError) throw new Error(`Could not load notifications: ${notificationsError.message}`);

  const actorIds = [...new Set(notifications.map((notification) => notification.actor_id))];
  const messageIds = notifications
    .map((notification) => notification.message_id)
    .filter((messageId): messageId is string => messageId !== null);
  const [actorsResult, messagesResult] = await Promise.all([
    actorIds.length > 0
      ? supabase.from("profiles").select("id, username, full_name, avatar_url").in("id", actorIds)
      : Promise.resolve({ data: [], error: null }),
    messageIds.length > 0
      ? supabase.from("messages").select("id, conversation_id").in("id", messageIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (actorsResult.error) throw new Error(`Could not load notification senders: ${actorsResult.error.message}`);
  if (messagesResult.error) throw new Error(`Could not load linked conversations: ${messagesResult.error.message}`);

  const actors = actorsResult.data;
  const messages = messagesResult.data;
  const conversationByMessageId = Object.fromEntries(
    (messages ?? []).map((message) => [message.id, message.conversation_id]),
  );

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
      <NotificationsList
        initialNotifications={notifications}
        actors={actors}
        conversationByMessageId={conversationByMessageId}
      />
    </AppShell>
  );
}
