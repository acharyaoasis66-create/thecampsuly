import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/components/app-shell";
import { MessagesThread, type MessageParticipant } from "@/app/components/messages-thread";
import { inviteGroupMembers } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { measureServerOperation } from "@/lib/performance/server";
import MessageDetailLoading from "./loading";

type AuthenticatedContext = Awaited<ReturnType<typeof getAuthenticatedAppContext>>;

async function MessageContent({
  id,
  errorMessage,
  supabase,
  user,
  profile,
}: {
  id: string;
  errorMessage?: string;
  supabase: AuthenticatedContext["supabase"];
  user: AuthenticatedContext["user"];
  profile: AuthenticatedContext["profile"];
}) {
  const membersResult = await measureServerOperation(
    "message-thread",
    "memberships.verify_and_list",
    "sequential",
    () => supabase.from("conversation_members")
      .select("user_id, role, last_read_at")
      .eq("conversation_id", id),
    (result) => Boolean(result.error),
  );
  if (membersResult.error) throw new Error(`Could not load conversation members: ${membersResult.error.message}`);
  if (!membersResult.data.some((member) => member.user_id === user.id)) redirect("/messages");

  const conversationPromise = measureServerOperation(
    "message-thread",
    "conversation.load",
    "parallel",
    () => supabase.from("conversations")
      .select("id, conversation_type, title")
      .eq("id", id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  const messagesPromise = measureServerOperation(
    "message-thread",
    "messages.initial_page",
    "parallel",
    () => supabase.from("messages")
      .select("id, conversation_id, sender_id, content, created_at")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
    (result) => Boolean(result.error),
  );
  const memberIds = membersResult.data.map((member) => member.user_id);
  const profilesPromise = measureServerOperation(
    "message-thread",
    "profiles.participants",
    "parallel",
    () => supabase.from("profiles")
      .select("id, username, full_name, avatar_url")
      .in("id", memberIds),
    (result) => Boolean(result.error),
  );

  const [conversationResult, messagesResult, profilesResult] = await Promise.all([
    conversationPromise,
    messagesPromise,
    profilesPromise,
  ]);
  if (conversationResult.error) throw new Error(`Could not load this conversation: ${conversationResult.error.message}`);
  const conversation = conversationResult.data;
  if (!conversation) redirect("/messages");
  if (messagesResult.error) throw new Error(`Could not load messages: ${messagesResult.error.message}`);
  if (profilesResult.error) throw new Error(`Could not load conversation participants: ${profilesResult.error.message}`);

  const profilesById = new Map(profilesResult.data.map((member) => [member.id, member]));
  const participants: MessageParticipant[] = membersResult.data.map((member) => {
    const memberProfile = profilesById.get(member.user_id);
    return {
      id: member.user_id,
      username: memberProfile?.username ?? "student",
      full_name: memberProfile?.full_name ?? "Student",
      avatar_url: memberProfile?.avatar_url ?? null,
      last_read_at: member.last_read_at,
    };
  });
  const messages = [...messagesResult.data].reverse();
  const otherParticipants = participants.filter((member) => member.id !== user.id);
  const title = conversation.conversation_type === "group"
    ? conversation.title ?? "Group conversation"
    : otherParticipants[0]?.full_name ?? "Conversation";
  const myMembership = membersResult.data.find((member) => member.user_id === user.id);

  const context = (
    <>
      <div className="context-note">
        <p className="eyebrow">{conversation.conversation_type === "group" ? "GROUP CONVERSATION" : "DIRECT MESSAGE"}</p>
        <h2>{title}</h2>
        <p>{participants.map((participant) => `@${participant.username}`).join(" · ")}</p>
      </div>
      {conversation.conversation_type === "group" && myMembership?.role === "admin" && (
        <div className="context-note context-rule">
          <p className="eyebrow">GROUP ADMIN</p>
          <form className="group-invite-form" action={inviteGroupMembers}>
            <input type="hidden" name="conversationId" value={id} />
            <label htmlFor="invite-usernames">Invite students by username</label>
            <input id="invite-usernames" name="usernames" required placeholder="@alex, sam_2" />
            <button className="button button-secondary" type="submit">Invite</button>
          </form>
        </div>
      )}
    </>
  );

  return (
    <AppShell profile={profile} active="messages" context={context}>
      {errorMessage && <p className="form-message form-error ecosystem-message" role="alert">{errorMessage}</p>}
      <MessagesThread
        key={id}
        conversationId={id}
        currentUserId={user.id}
        initialMessages={messages}
        participants={participants}
        group={conversation.conversation_type === "group"}
      />
    </AppShell>
  );
}

export interface MessageDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}

export default async function MessageDetailPage({
  params,
  searchParams,
}: MessageDetailPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const context = await getAuthenticatedAppContext();
  return (
    <AppShell profile={context.profile} active="messages">
      <Suspense fallback={<MessageDetailLoading />}>
        <MessageContent
          id={id}
          errorMessage={query.error}
          supabase={context.supabase}
          user={context.user}
          profile={context.profile}
        />
      </Suspense>
    </AppShell>
  );
}
