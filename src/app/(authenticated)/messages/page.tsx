import { Suspense } from "react";
import { ArrowDownRight, MessageCircle, Search, UsersRound } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { MigrationNotice } from "@/app/components/migration-notice";
import { MessagesInboxLive, type InboxConversation } from "@/app/components/messages-inbox-live";
import { createGroupMessage, startDirectMessage } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";
import { measureServerOperation } from "@/lib/performance/server";

type AuthenticatedContext = Awaited<ReturnType<typeof getAuthenticatedAppContext>>;

async function InboxConversations({
  supabase,
  userId,
  query,
}: {
  supabase: AuthenticatedContext["supabase"];
  userId: string;
  query: string;
}) {
  const membershipsResult = await measureServerOperation(
    "messages-inbox",
    "memberships.current_user",
    "sequential",
    () => supabase
      .from("conversation_members")
      .select("conversation_id, is_pinned, last_read_at")
      .eq("user_id", userId)
      .order("is_pinned", { ascending: false }),
    (result) => Boolean(result.error),
  );
  if (isMigrationMissing(membershipsResult.error)) {
    return <MigrationNotice migration="20261202173000_messaging.sql" moduleName="Messaging" />;
  }
  if (membershipsResult.error) throw new Error(`Could not load your inbox: ${membershipsResult.error.message}`);
  const conversationIds = membershipsResult.data.map((membership) => membership.conversation_id);

  if (conversationIds.length === 0) {
    return (
      <section className="ecosystem-section inbox-section">
        <div className="ecosystem-section-heading"><h2>Recent conversations</h2><span>0</span></div>
        <MessagesInboxLive initialConversations={[]} currentUserId={userId} query={query} />
      </section>
    );
  }

  const conversationsPromise = measureServerOperation(
    "messages-inbox",
    "conversations.list",
    "parallel",
    () => supabase.from("conversations")
      .select("id, conversation_type, title, updated_at")
      .in("id", conversationIds)
      .order("updated_at", { ascending: false }),
    (result) => Boolean(result.error),
  );
  const participantsPromise = measureServerOperation(
    "messages-inbox",
    "memberships.participants",
    "parallel",
    () => supabase.from("conversation_members")
      .select("conversation_id, user_id, last_read_at")
      .in("conversation_id", conversationIds),
    (result) => Boolean(result.error),
  );
  const messagesPromise = measureServerOperation(
    "messages-inbox",
    "messages.latest_previews",
    "parallel",
    () => supabase.from("messages")
      .select("id, conversation_id, sender_id, content, created_at")
      .in("conversation_id", conversationIds)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(200),
    (result) => Boolean(result.error),
  );

  const participantsResult = await participantsPromise;
  if (participantsResult.error) throw new Error(`Could not load conversation members: ${participantsResult.error.message}`);
  const participantIds = [...new Set(participantsResult.data.map((member) => member.user_id))];
  const profilesPromise = participantIds.length
    ? measureServerOperation(
      "messages-inbox",
      "profiles.participants",
      "parallel",
      () => supabase.from("profiles").select("id, username, full_name, avatar_url").in("id", participantIds),
      (result) => Boolean(result.error),
    )
    : Promise.resolve({ data: [], error: null });

  const [conversationsResult, messagesResult, profilesResult] = await Promise.all([
    conversationsPromise,
    messagesPromise,
    profilesPromise,
  ]);
  if (conversationsResult.error) throw new Error(`Could not load conversations: ${conversationsResult.error.message}`);
  if (messagesResult.error) throw new Error(`Could not load recent messages: ${messagesResult.error.message}`);
  if (profilesResult.error) throw new Error(`Could not load conversation profiles: ${profilesResult.error.message}`);

  const profilesById = new Map((profilesResult.data ?? []).map((item) => [item.id, item]));
  const membershipById = new Map(membershipsResult.data.map((item) => [item.conversation_id, item]));
  const membersByConversation = new Map<string, typeof participantsResult.data>();
  for (const member of participantsResult.data) {
    const current = membersByConversation.get(member.conversation_id) ?? [];
    current.push(member);
    membersByConversation.set(member.conversation_id, current);
  }
  const lastMessageByConversation = new Map<string, NonNullable<typeof messagesResult.data>[number]>();
  for (const message of messagesResult.data) {
    if (!lastMessageByConversation.has(message.conversation_id)) {
      lastMessageByConversation.set(message.conversation_id, message);
    }
  }

  const conversations: InboxConversation[] = conversationsResult.data.map((conversation) => {
    const members = membersByConversation.get(conversation.id) ?? [];
    const otherMembers = members.filter((member) => member.user_id !== userId);
    const name = conversation.conversation_type === "group"
      ? conversation.title ?? "Group conversation"
      : otherMembers.map((member) => profilesById.get(member.user_id)?.full_name).filter(Boolean).join(", ") || "Student conversation";
    const usernames = otherMembers
      .map((member) => profilesById.get(member.user_id)?.username)
      .filter((username): username is string => Boolean(username));
    const lastMessage = lastMessageByConversation.get(conversation.id);
    return {
      ...conversation,
      name,
      usernames,
      avatarUrl: otherMembers.length === 1
        ? profilesById.get(otherMembers[0].user_id)?.avatar_url ?? null
        : null,
      lastMessage,
      pinned: membershipById.get(conversation.id)?.is_pinned ?? false,
      lastReadAt: membershipById.get(conversation.id)?.last_read_at ?? null,
      unreadCount: 0,
    };
  }).filter((conversation) => {
    if (!query) return true;
    const searchText = `${conversation.name} ${conversation.usernames.join(" ")} ${conversation.lastMessage?.content ?? ""}`.toLowerCase();
    return searchText.includes(query.toLowerCase());
  }).sort((left, right) => Number(right.pinned) - Number(left.pinned)
    || (right.lastMessage?.created_at ?? right.updated_at).localeCompare(left.lastMessage?.created_at ?? left.updated_at)
    || (right.lastMessage?.id ?? "").localeCompare(left.lastMessage?.id ?? ""));

  return (
    <section className="ecosystem-section inbox-section">
      <div className="ecosystem-section-heading"><h2>Recent conversations</h2><span>{conversations.length}</span></div>
      <MessagesInboxLive
        key={conversations.map((conversation) =>
          `${conversation.id}:${conversation.pinned}:${conversation.lastMessage?.id ?? ""}`,
        ).join("|")}
        initialConversations={conversations}
        currentUserId={userId}
        query={query}
      />
    </section>
  );
}

export interface MessagesPageProps {
  searchParams: Promise<{ q?: string; error?: string }>;
}

export default async function MessagesPage({ searchParams }: MessagesPageProps) {
  const params = await searchParams;
  const { supabase, user, profile } = await getAuthenticatedAppContext();
  const query = (params.q ?? "").trim().slice(0, 100);
  const context = (
    <div className="context-note">
      <p className="eyebrow">PRIVATE BY DEFAULT</p>
      <h2>Your conversations</h2>
      <p>Only invited members can read a conversation. Direct messages are limited to students whose profiles are discoverable to you.</p>
    </div>
  );

  return (
    <AppShell profile={profile} active="messages" context={context}>
      <header className="ecosystem-header">
        <div className="messages-hero-topline">
          <p className="eyebrow"><span className="eyebrow-mark" /> THE CAMPUSLY COMMONS</p>
          <span className="messages-private-note"><span /> Your conversations are private</span>
        </div>
        <div className="messages-hero-copy">
          <div>
            <h1>Good chats<br /><em>start here.</em></h1>
            <p>Catch up, make a plan, or say hi to someone new.</p>
          </div>
          <span className="messages-hero-mark" aria-hidden="true">
            <MessageCircle size={34} strokeWidth={1.5} />
            <i><ArrowDownRight size={17} /></i>
          </span>
        </div>
        <form className="ecosystem-search" action="/messages" role="search">
          <Search size={18} />
          <label className="visually-hidden" htmlFor="messages-search">Search conversations</label>
          <input id="messages-search" name="q" defaultValue={query} placeholder="Search people and conversations…" />
          <button type="submit">Search</button>
        </form>
      </header>

      {params.error && <p className="form-message form-error ecosystem-message" role="alert">{params.error}</p>}

      <section className="message-start-section">
        <details className="ecosystem-create message-action-card">
          <summary>
            <span className="message-action-icon"><MessageCircle size={18} /></span>
            <span><strong>Find a friend</strong><small>Start a one-to-one conversation</small></span>
            <span className="message-action-chevron" aria-hidden="true">+</span>
          </summary>
          <form className="message-start-form" action={startDirectMessage}>
            <label htmlFor="direct-username">Student username</label>
            <input id="direct-username" name="username" required maxLength={24} placeholder="@username" />
            <button className="button button-dark" type="submit">Open conversation</button>
          </form>
        </details>
        <details className="ecosystem-create message-action-card">
          <summary>
            <span className="message-action-icon message-action-group"><UsersRound size={18} /></span>
            <span><strong>Bring your circle together</strong><small>Make a group for the next big idea</small></span>
            <span className="message-action-chevron" aria-hidden="true">+</span>
          </summary>
          <form className="message-start-form message-start-group" action={createGroupMessage}>
            <label htmlFor="group-title">Group name</label>
            <input id="group-title" name="title" required maxLength={80} />
            <label htmlFor="group-usernames">Student usernames, separated by commas</label>
            <input id="group-usernames" name="usernames" required placeholder="@alex, sam_2" />
            <button className="button button-dark" type="submit">Create group</button>
          </form>
        </details>
      </section>

      <Suspense fallback={<section className="ecosystem-section inbox-section" aria-busy="true"><div className="ecosystem-section-heading"><h2>Recent conversations</h2></div><p className="visually-hidden" role="status">Loading conversations</p></section>}>
        <InboxConversations supabase={supabase} userId={user.id} query={query} />
      </Suspense>
    </AppShell>
  );
}
