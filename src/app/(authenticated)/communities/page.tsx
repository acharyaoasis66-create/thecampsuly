import Link from "next/link";
import { ArrowUpRight, Plus, Search, UsersRound } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { ActionSubmitButton } from "@/app/components/action-submit-button";
import { OptimisticActionButton } from "@/app/components/optimistic-action-button";
import { MigrationNotice } from "@/app/components/migration-notice";
import { RouteContentMarker } from "@/app/components/route-content-marker";
import { submitCreateCommunity, joinCommunity } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface CommunitiesPageProps {
  searchParams: Promise<{ q?: string; category?: string }>;
}

export default async function CommunitiesPage({ searchParams }: CommunitiesPageProps) {
  const params = await searchParams;
  const { supabase, user, profile } = await getAuthenticatedAppContext();

  const query = (params.q ?? "").trim().slice(0, 100);
  const category = (params.category ?? "").trim().slice(0, 60);
  let communitiesQuery = supabase
    .from("communities")
    .select("id, name, slug, description, category, visibility, member_count")
    .order("member_count", { ascending: false })
    .limit(60);
  if (category) communitiesQuery = communitiesQuery.eq("category", category);
  if (query) communitiesQuery = communitiesQuery.ilike("name", `%${query}%`);
  const [communitiesResult, membershipsResult] = await Promise.all([
    communitiesQuery,
    supabase
      .from("community_memberships")
      .select("community_id, role, status")
      .eq("user_id", user.id),
  ]);
  if (isMigrationMissing(communitiesResult.error)) {
    return (
      <AppShell profile={profile} active="communities">
        <MigrationNotice migration="20261202170000_student_ecosystem.sql" moduleName="Communities" />
      </AppShell>
    );
  }
  if (communitiesResult.error) throw new Error(`Could not load communities: ${communitiesResult.error.message}`);
  if (membershipsResult.error) throw new Error(`Could not load community memberships: ${membershipsResult.error.message}`);

  const membershipByCommunity = new Map(
    membershipsResult.data.map((membership) => [membership.community_id, membership]),
  );

  const categories = [...new Set(communitiesResult.data.map((community) => community.category))].slice(0, 12);
  const context = (
    <div className="context-note">
      <p className="eyebrow">COMMUNITY DESK</p>
      <h2>Find your people</h2>
      <p>Join an existing circle or create a moderated community around a subject you care about.</p>
      <Link className="context-link" href="/communities">Browse all <ArrowUpRight size={14} /></Link>
    </div>
  );

  return (
    <AppShell profile={profile} active="communities" context={context}>
      <RouteContentMarker route="communities" feature="community-list" />
      <RouteContentMarker route="communities" feature="community-list" stage="primary-complete" />
      <header className="ecosystem-header community-hub-header">
        <p className="eyebrow"><span className="eyebrow-mark" /> STUDENT CIRCLES</p>
        <h1>Communities</h1>
        <p className="ecosystem-intro">Find your people, build something together.</p>
        <form className="ecosystem-search" action="/communities" role="search">
          <Search size={18} />
          <label className="visually-hidden" htmlFor="community-search">Search communities</label>
          <input id="community-search" name="q" defaultValue={query} placeholder="Search communities…" />
          <button type="submit">Search</button>
        </form>
      </header>

      {categories.length > 0 && (
        <nav className="ecosystem-filters" aria-label="Community categories">
          <Link className={!category ? "is-selected" : ""} href="/communities">All</Link>
          {categories.map((item) => (
            <Link className={category === item ? "is-selected" : ""} href={`/communities?category=${encodeURIComponent(item)}`} key={item}>{item}</Link>
          ))}
        </nav>
      )}

      <section className="ecosystem-section">
        <div className="ecosystem-section-heading">
          <h2>{query ? `Results for “${query}”` : "Discover communities"}</h2>
          <span>{communitiesResult.data.length}</span>
        </div>
        {communitiesResult.data.length === 0 ? (
          <div className="ecosystem-empty">
            <UsersRound size={24} />
            <h3>No communities found</h3>
            <p>Start a circle for your campus, subject or interest.</p>
          </div>
        ) : (
          <div className="ecosystem-list">
            {communitiesResult.data.map((community) => {
              const membership = membershipByCommunity.get(community.id);
              return (
                <article className="ecosystem-list-item" key={community.id}>
                  <div>
                    <p className="eyebrow">{community.category} · {community.visibility}</p>
                    <Link href={`/communities/${community.slug}`}><h3>{community.name}</h3></Link>
                    <p>{community.description}</p>
                    <small>{community.member_count} members</small>
                  </div>
                  {membership?.status === "active" ? (
                    <Link className="button button-secondary" href={`/communities/${community.slug}`}>Open</Link>
                  ) : membership?.status === "pending" ? (
                    <span className="status-label">Request pending</span>
                  ) : (
                    <OptimisticActionButton
                      action={joinCommunity}
                      fields={{
                        communityId: community.id,
                        status: community.visibility === "private" ? "pending" : "active",
                      }}
                      className="button button-signal"
                      label={community.visibility === "private" ? "Request" : "Join"}
                      pendingLabel={community.visibility === "private" ? "Requesting…" : "Joining…"}
                      completedLabel={community.visibility === "private" ? "Request sent" : "Joined"}
                      completedHref={community.visibility === "public" ? `/communities/${community.slug}` : undefined}
                    />
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <details className="ecosystem-create">
        <summary><Plus size={16} /> Create a community</summary>
        <form className="ecosystem-form" action={submitCreateCommunity}>
          <label>Name<input name="name" required maxLength={80} /></label>
          <label>Address<input name="slug" required maxLength={80} pattern="[a-z0-9][a-z0-9-]*" placeholder="robotics-club" /></label>
          <label>Category<input name="category" required maxLength={60} placeholder="Technology" /></label>
          <label>Visibility<select name="visibility"><option value="public">Public</option><option value="private">Private</option></select></label>
          <label className="ecosystem-form-wide">Description<textarea name="description" required maxLength={600} /></label>
          <label className="ecosystem-form-wide">Community rules<textarea name="rules" maxLength={2000} placeholder="Optional guidelines for members" /></label>
          <ActionSubmitButton className="button button-dark ecosystem-form-wide" pendingLabel="Creating…">
            Create community
          </ActionSubmitButton>
        </form>
      </details>
    </AppShell>
  );
}
