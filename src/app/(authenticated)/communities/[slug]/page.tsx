import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Megaphone } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { MigrationNotice } from "@/app/components/migration-notice";
import { OptimisticActionButton } from "@/app/components/optimistic-action-button";
import {
  joinCommunity,
  leaveCommunity,
  reviewCommunityRequest,
  setCommunityModerator,
  setCommunityPostPinned,
  submitCommunityPost,
} from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface CommunityDetailProps {
  params: Promise<{ slug: string }>;
}

export default async function CommunityDetailPage({ params }: CommunityDetailProps) {
  const { slug } = await params;
  const { supabase, user, profile } = await getAuthenticatedAppContext();

  const { data: community, error } = await supabase
    .from("communities")
    .select("id, owner_id, name, slug, description, rules, category, visibility, member_count")
    .eq("slug", slug)
    .maybeSingle();
  if (isMigrationMissing(error)) {
    return (
      <AppShell profile={profile} active="communities">
        <MigrationNotice migration="20261202170000_student_ecosystem.sql" moduleName="Communities" />
      </AppShell>
    );
  }
  if (error) throw new Error(`Could not load community: ${error.message}`);
  if (!community) redirect("/communities");

  const { data: membership } = await supabase
    .from("community_memberships")
    .select("role, status")
    .eq("community_id", community.id)
    .eq("user_id", user.id)
    .maybeSingle();

  const isMember = membership?.status === "active";
  const postsResult = isMember
    ? await supabase
      .from("posts")
      .select("id, content, is_announcement, is_pinned, created_at, author_id")
      .eq("community_id", community.id)
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(40)
    : { data: [] };
  if ("error" in postsResult && postsResult.error) throw new Error(`Could not load community posts: ${postsResult.error.message}`);
  const posts = postsResult.data ?? [];
  const canModerate = membership?.status === "active" && ["owner", "moderator"].includes(membership.role);
  const isOwner = membership?.role === "owner";

  const memberResults = canModerate
    ? await supabase.from("community_memberships")
      .select("user_id, role, status")
      .eq("community_id", community.id)
      .order("status", { ascending: true })
      .order("created_at", { ascending: true })
    : { data: [], error: null };
  if (memberResults.error) throw new Error(`Could not load community members: ${memberResults.error.message}`);

  const authorIds = [...new Set([
    ...posts.map((post) => post.author_id),
    ...(memberResults.data ?? []).map((member) => member.user_id),
  ])];
  const authorsResult = authorIds.length
    ? await supabase.from("profiles").select("id, username, full_name").in("id", authorIds)
    : { data: [], error: null };
  if (authorsResult.error) throw new Error(`Could not load community profiles: ${authorsResult.error.message}`);
  const authorById = new Map((authorsResult.data ?? []).map((author) => [author.id, author]));

  const context = (
    <div className="context-note">
      <p className="eyebrow">{community.category}</p>
      <h2>{community.member_count} members</h2>
      <p>{community.visibility === "private" ? "Private community" : "Open student community"}</p>
    </div>
  );

  return (
    <AppShell profile={profile} active="communities" context={context}>
      <header className="community-detail-header">
        <Link className="back-link" href="/communities"><ArrowLeft size={15} /> All communities</Link>
        <p className="eyebrow">{community.category} · {community.visibility}</p>
        <h1>{community.name}</h1>
        <p className="ecosystem-description">{community.description}</p>
        {community.rules && <p className="community-rules"><strong>Community rules</strong><br />{community.rules}</p>}
        {membership?.status === "active" && membership.role === "owner" ? (
          <span className="status-label">Community owner</span>
        ) : membership?.status === "active" ? (
          <OptimisticActionButton
            action={joinCommunity}
            deactivateAction={leaveCommunity}
            fields={{ communityId: community.id, status: community.visibility === "private" ? "pending" : "active" }}
            initialActive
            className="button button-secondary"
            label={community.visibility === "private" ? "Request membership" : "Join community"}
            pendingLabel="Joining…"
            completedLabel="Member"
            deactivateLabel="Leave community"
            deactivatePendingLabel="Leaving…"
          />
        ) : membership?.status === "pending" ? (
          <span className="status-label">Membership request pending</span>
        ) : (
          <OptimisticActionButton
            action={joinCommunity}
            fields={{ communityId: community.id, status: community.visibility === "private" ? "pending" : "active" }}
            className="button button-signal"
            label={community.visibility === "private" ? "Request membership" : "Join community"}
            pendingLabel={community.visibility === "private" ? "Requesting…" : "Joining…"}
            completedLabel={community.visibility === "private" ? "Request pending" : "Joined"}
          />
        )}
      </header>

      {isMember ? (
        <>
          {canModerate && (memberResults.data ?? []).some((member) => member.status === "pending") && (
            <section className="ecosystem-section community-requests">
              <div className="ecosystem-section-heading"><h2>Membership requests</h2></div>
              {(memberResults.data ?? []).filter((member) => member.status === "pending").map((member) => (
                <article className="community-member-row" key={member.user_id}>
                  <span>{authorById.get(member.user_id)?.full_name ?? "Student"} <small>@{authorById.get(member.user_id)?.username ?? "student"}</small></span>
                  <form action={reviewCommunityRequest}>
                    <input type="hidden" name="communityId" value={community.id} />
                    <input type="hidden" name="userId" value={member.user_id} />
                    <input type="hidden" name="decision" value="approve" />
                    <button className="button button-secondary" type="submit">Approve</button>
                  </form>
                  <form action={reviewCommunityRequest}>
                    <input type="hidden" name="communityId" value={community.id} />
                    <input type="hidden" name="userId" value={member.user_id} />
                    <input type="hidden" name="decision" value="decline" />
                    <button className="quiet-button" type="submit">Decline</button>
                  </form>
                </article>
              ))}
            </section>
          )}
          {isOwner && (
            <section className="ecosystem-section community-members">
              <div className="ecosystem-section-heading"><h2>Community members</h2><span>{(memberResults.data ?? []).filter((member) => member.status === "active").length}</span></div>
              {(memberResults.data ?? []).filter((member) => member.status === "active" && member.role !== "owner").map((member) => (
                <article className="community-member-row" key={member.user_id}>
                  <span>{authorById.get(member.user_id)?.full_name ?? "Student"} <small>@{authorById.get(member.user_id)?.username ?? "student"}</small></span>
                  <form action={setCommunityModerator}>
                    <input type="hidden" name="communityId" value={community.id} />
                    <input type="hidden" name="userId" value={member.user_id} />
                    <input type="hidden" name="isModerator" value={String(member.role !== "moderator")} />
                    <button className="button button-secondary" type="submit">
                      {member.role === "moderator" ? "Remove moderator" : "Make moderator"}
                    </button>
                  </form>
                </article>
              ))}
            </section>
          )}
          <form className="community-composer" action={submitCommunityPost}>
            <input type="hidden" name="communityId" value={community.id} />
            <label className="visually-hidden" htmlFor="community-post">Post to {community.name}</label>
            <textarea id="community-post" name="content" maxLength={3000} required placeholder={`Share with ${community.name}…`} />
            {membership?.role === "owner" || membership?.role === "moderator" ? (
              <label className="moderator-toggle"><input type="checkbox" name="announcement" /> <Megaphone size={14} /> Announcement</label>
            ) : null}
            <button className="button button-dark" type="submit">Publish</button>
          </form>
          <section className="ecosystem-section">
            <div className="ecosystem-section-heading"><h2>Community posts</h2><span>{posts?.length ?? 0}</span></div>
            {posts.length === 0 ? (
              <p className="ecosystem-empty">No posts have been shared here yet.</p>
            ) : (
              <div className="ecosystem-list">
                {posts.map((post) => {
                  const author = authorById.get(post.author_id);
                  return (
                    <article className="community-post" key={post.id}>
                      {post.is_announcement && <p className="eyebrow"><Megaphone size={13} /> Announcement</p>}
                      {post.is_pinned && <p className="eyebrow">PINNED</p>}
                      <p>{post.content}</p>
                      <small>{author ? `@${author.username}` : "Member"} · {new Date(post.created_at).toLocaleDateString()}</small>
                      {canModerate && (
                        <form action={setCommunityPostPinned}>
                          <input type="hidden" name="communityId" value={community.id} />
                          <input type="hidden" name="postId" value={post.id} />
                          <input type="hidden" name="isPinned" value={String(post.is_pinned)} />
                          <button className="quiet-button" type="submit">{post.is_pinned ? "Unpin" : "Pin"}</button>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        <p className="ecosystem-empty">Join this community to read and publish its discussions.</p>
      )}
    </AppShell>
  );
}
