import Link from "next/link";
import { ArrowUpRight, MessageCircle, Pin, Search, UsersRound } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { MigrationNotice } from "@/app/components/migration-notice";
import { createGroupMessage, pinConversation, startDirectMessage } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface MessagesPageProps {
  searchParams: Promise<{ q?: string; error?: string }>;
}

export default async function MessagesPage({ searchParams }: MessagesPageProps) {
  const params = await searchParams;
  const { supabase, user, profile } = await getAuthenticatedAppContext();
  const membershipsResult = await supabase
    .from("conversation_members")
    .select("conversation_id, is_pinned, last_read_at")
    .eq("user_id", user.id)
    .order("is_pinned", { ascending: false });

  const query = (params.q ?? "").trim().slice(0, 100);
  if (isMigrationMissing(membershipsResult.error)) {
    return (
      <AppShell profile={profile} active="messages">
        <MigrationNotice migration="20261202173000_messaging.sql" moduleName="Messaging" />
      </AppShell>
    );
  }
  if (membershipsResult.error) throw new Error(`Could not load your inbox: ${membershipsResult.error.message}`);
  const conversationIds = membershipsResult.data.map((membership) => membership.conversation_id);

  const [conversationsResult, participantsResult, messagesResult] = conversationIds.length
    ? await Promise.all([
      supabase.from("conversations")
        .select("id, conversation_type, title, updated_at")
        .in("id", conversationIds)
        .order("updated_at", { ascending: false }),
      supabase.from("conversation_members")
        .select("conversation_id, user_id, last_read_at")
        .in("conversation_id", conversationIds),
      supabase.from("messages")
        .select("id, conversation_id, sender_id, content, created_at")
        .in("conversation_id", conversationIds)
        .order("created_at", { ascending: false })
        .limit(200),
    ])
    : [
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
    ];
  if (conversationsResult.error) throw new Error(`Could not load conversations: ${conversationsResult.error.message}`);
  if (participantsResult.error) throw new Error(`Could not load conversation members: ${participantsResult.error.message}`);
  if (messagesResult.error) throw new Error(`Could not load recent messages: ${messagesResult.error.message}`);

  const participantIds = [...new Set((participantsResult.data ?? []).map((member) => member.user_id))];
  const profilesResult = participantIds.length
    ? await supabase.from("profiles").select("id, username, full_name, avatar_url").in("id", participantIds)
    : { data: [], error: null };
  if (profilesResult.error) throw new Error(`Could not load conversation profiles: ${profilesResult.error.message}`);
  const profilesById = new Map((profilesResult.data ?? []).map((item) => [item.id, item]));
  const membershipById = new Map(membershipsResult.data.map((item) => [item.conversation_id, item]));
  const membersByConversation = new Map<string, typeof participantsResult.data>();
  for (const member of participantsResult.data ?? []) {
    const current = membersByConversation.get(member.conversation_id) ?? [];
    current.push(member);
    membersByConversation.set(member.conversation_id, current);
  }
  const lastMessageByConversation = new Map<string, NonNullable<typeof messagesResult.data>[number]>();
  for (const message of messagesResult.data ?? []) {
    if (!lastMessageByConversation.has(message.conversation_id)) {
      lastMessageByConversation.set(message.conversation_id, message);
    }
  }

  const conversations = (conversationsResult.data ?? []).map((conversation) => {
    const members = membersByConversation.get(conversation.id) ?? [];
    const otherMembers = members.filter((member) => member.user_id !== user.id);
    const name = conversation.conversation_type === "group"
      ? conversation.title ?? "Group conversation"
      : otherMembers.map((member) => profilesById.get(member.user_id)?.full_name).filter(Boolean).join(", ") || "Student conversation";
    const usernames = otherMembers.map((member) => profilesById.get(member.user_id)?.username).filter(Boolean);
    const lastMessage = lastMessageByConversation.get(conversation.id);
    return {
      ...conversation,
      name,
      usernames,
      lastMessage,
      pinned: membershipById.get(conversation.id)?.is_pinned ?? false,
    };
  }).filter((conversation) => {
    if (!query) return true;
    const searchText = `${conversation.name} ${conversation.usernames.join(" ")} ${conversation.lastMessage?.content ?? ""}`.toLowerCase();
    return searchText.includes(query.toLowerCase());
  }).sort((left, right) => Number(right.pinned) - Number(left.pinned)
    || (right.lastMessage?.created_at ?? right.updated_at).localeCompare(left.lastMessage?.created_at ?? left.updated_at));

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
        <p className="eyebrow"><span className="eyebrow-mark" /> STUDENT MESSAGES</p>
        <h1>Inbox</h1>
        <form className="ecosystem-search" action="/messages" role="search">
          <Search size={18} />
          <label className="visually-hidden" htmlFor="messages-search">Search conversations</label>
          <input id="messages-search" name="q" defaultValue={query} placeholder="Search people and conversations…" />
          <button type="submit">Search</button>
        </form>
      </header>

      {params.error && <p className="form-message form-error ecosystem-message" role="alert">{params.error}</p>}

      <section className="message-start-section">
        <details className="ecosystem-create">
          <summary><MessageCircle size={16} /> Start a direct message</summary>
          <form className="message-start-form" action={startDirectMessage}>
            <label htmlFor="direct-username">Student username</label>
            <input id="direct-username" name="username" required maxLength={24} placeholder="@username" />
            <button className="button button-dark" type="submit">Open conversation</button>
          </form>
        </details>
        <details className="ecosystem-create">
          <summary><UsersRound size={16} /> Create a group conversation</summary>
          <form className="message-start-form message-start-group" action={createGroupMessage}>
            <label htmlFor="group-title">Group name</label>
            <input id="group-title" name="title" required maxLength={80} />
            <label htmlFor="group-usernames">Student usernames, separated by commas</label>
            <input id="group-usernames" name="usernames" required placeholder="@alex, sam_2" />
            <button className="button button-dark" type="submit">Create group</button>
          </form>
        </details>
      </section>

      <section className="ecosystem-section inbox-section">
        <div className="ecosystem-section-heading"><h2>Recent conversations</h2><span>{conversations.length}</span></div>
        {conversations.length === 0 ? (
          <div className="ecosystem-empty">
            <MessageCircle size={24} />
            <h3>{query ? "No matching conversations" : "Your inbox is quiet"}</h3>
            <p>{query ? "Try another name or message." : "Start a direct message or create a group to begin."}</p>
          </div>
        ) : (
          <div className="conversation-list">
            {conversations.map((conversation) => (
              <article className="conversation-row" key={conversation.id}>
                <Link className="conversation-main" href={`/messages/${conversation.id}`}>
                  <span className="conversation-mark">{conversation.conversation_type === "group" ? <UsersRound size={18} /> : <MessageCircle size={18} />}</span>
                  <span className="conversation-copy">
                    <strong>{conversation.name}</strong>
                    <small>{conversation.usernames.map((username) => `@${username}`).join(", ")}</small>
                    <span>{conversation.lastMessage?.content ?? "No messages yet"}</span>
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
      </section>
    </AppShell>
  );
}
