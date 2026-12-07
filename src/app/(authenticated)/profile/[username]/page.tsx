import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { ActionSubmitButton } from "@/app/components/action-submit-button";
import { Avatar } from "@/app/components/avatar";
import { FeedList, FeedLoadingFallback } from "@/app/components/feed-list";
import { FollowButton, ProfileFollowerCount } from "@/app/components/follow-button";
import { RouteContentMarker } from "@/app/components/route-content-marker";
import { startDirectMessage } from "@/app/ecosystem-actions";
import { getFeedPage, type FeedPage } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { measureServerOperation } from "@/lib/performance/server";

type AuthenticatedContext = Awaited<ReturnType<typeof getAuthenticatedAppContext>>;
type ProfileRow = Awaited<ReturnType<typeof loadProfile>>["profile"];
type RelationshipPromise = ReturnType<typeof loadRelationship>;

function loadProfileConnections(
  supabase: AuthenticatedContext["supabase"],
  profileId: string,
  direction: "followers" | "following",
) {
  return measureServerOperation(
    "profile",
    "connections.list",
    "parallel",
    () => supabase.rpc("get_profile_connections", {
      p_profile_id: profileId,
      p_direction: direction,
      p_limit: 50,
      p_offset: 0,
    }),
    (result) => Boolean(result.error),
  );
}

async function loadProfile(supabase: AuthenticatedContext["supabase"], username: string) {
  const { data: profile, error } = await measureServerOperation(
    "profile",
    "profile.load_target",
    "sequential",
    () => supabase
      .from("profiles")
      .select("id, username, full_name, institution_name, course, graduation_year, bio, is_public, avatar_url, cover_url, interests, skills, followers_count, following_count")
      .eq("username", username)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (error) throw new Error(`Could not load this profile: ${error.message}`);
  if (!profile) notFound();
  return { profile };
}

function loadRelationship(
  supabase: AuthenticatedContext["supabase"],
  viewerId: string,
  profileId: string,
) {
  return measureServerOperation(
    "profile",
    "relationship.follow_status",
    "parallel",
    () => supabase.from("follows")
      .select("status")
      .eq("follower_id", viewerId)
      .eq("followed_id", profileId)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
}

async function ProfileActions({
  profile,
  ownProfile,
  relationshipPromise,
}: {
  profile: NonNullable<ProfileRow>;
  ownProfile: boolean;
  relationshipPromise: RelationshipPromise | Promise<{ data: null; error: null }>;
}) {
  const relationshipResult = await relationshipPromise;
  if (relationshipResult.error) throw new Error(`Could not load follow status: ${relationshipResult.error.message}`);
  const status = relationshipResult.data?.status ?? null;

  if (ownProfile) {
    return <Link className="button button-dark profile-edit" href="/onboarding">Edit profile <ArrowUpRight size={15} /></Link>;
  }
  return (
    <div className="profile-actions">
      {(profile.is_public || status === "active") && (
        <form action={startDirectMessage}>
          <input type="hidden" name="username" value={profile.username} />
          <ActionSubmitButton className="button button-secondary profile-message" pendingLabel="Opening…">
            Message
          </ActionSubmitButton>
        </form>
      )}
      <FollowButton profileId={profile.id} initialStatus={status} isPublic={profile.is_public} />
    </div>
  );
}

async function ProfilePosts({
  feedPromise,
  userId,
  profileId,
}: {
  feedPromise: Promise<FeedPage>;
  userId: string;
  profileId: string;
}) {
  const { posts, nextOffset, reactionSummaryPromise, mediaPromise } = await feedPromise;
  return (
    <>
      <div className="profile-divider"><span>POSTS</span><span>{posts.length} SHOWN</span></div>
      <FeedList
        key={`${profileId}:${posts.map((post) => post.id).join(",")}`}
        initialPosts={posts}
        initialOffset={nextOffset}
        mode="profile"
        currentUserId={userId}
        authorId={profileId}
        reactionSummaryPromise={reactionSummaryPromise}
        mediaPromise={mediaPromise}
      />
    </>
  );
}

async function ProfileConnections({
  connectionsPromise,
  username,
  connectionType,
}: {
  connectionsPromise: ReturnType<typeof loadProfileConnections>;
  username: string;
  connectionType: "followers" | "following";
}) {
  const { data, error } = await connectionsPromise;
  if (error) throw new Error(`Could not load profile connections: ${error.message}`);
  return (
    <section className="profile-connections">
      <div className="profile-section-heading">
        <div><p className="eyebrow">THE PEOPLE AROUND THEM</p><h2>{connectionType === "followers" ? "Followers" : "Following"}</h2></div>
        <Link href={`/profile/${username}`}>Back to posts</Link>
      </div>
      {data.length > 0 ? data.map((connection) => (
        <Link className="student-result" href={`/profile/${connection.username}`} key={connection.id} prefetch={false}>
          <Avatar name={connection.full_name} src={connection.avatar_url} />
          <span><strong>{connection.full_name}</strong><small>@{connection.username}{connection.institution_name ? ` · ${connection.institution_name}` : ""}</small></span>
          <ArrowUpRight size={15} />
        </Link>
      )) : <p className="explore-empty">No visible connections here yet.</p>}
    </section>
  );
}

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ connections?: string }>;
}) {
  const [{ username }, { connections: requestedConnections }] = await Promise.all([params, searchParams]);
  const connectionType = requestedConnections === "followers" || requestedConnections === "following"
    ? requestedConnections
    : null;
  const { supabase, user, profile: viewer } = await getAuthenticatedAppContext();
  const { profile } = await loadProfile(supabase, username);
  const ownProfile = profile.id === user.id;
  const relationshipPromise = ownProfile
    ? Promise.resolve({ data: null, error: null })
    : loadRelationship(supabase, user.id, profile.id);

  if (!ownProfile && !profile.is_public) {
    const relationshipResult = await relationshipPromise;
    if (relationshipResult.error) throw new Error(`Could not load follow status: ${relationshipResult.error.message}`);
    if (relationshipResult.data?.status !== "active") notFound();
  }

  const feedPromise = connectionType ? null : getFeedPage("profile", 0, profile.id, undefined, "profile", true, true);
  const connectionsPromise = connectionType
    ? loadProfileConnections(supabase, profile.id, connectionType)
    : null;

  const context = (
    <>
      <div className="context-note">
        <p className="eyebrow">{profile.is_public ? "OPEN PROFILE" : "PRIVATE PROFILE"}</p>
        <h2>{profile.institution_name || "A student on Campusly"}</h2>
        <p>{profile.course || "Curious about what they’re learning and making."}</p>
      </div>
      {profile.interests.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">INTERESTS</p>
          <div className="profile-tag-list">{profile.interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
        </div>
      )}
      {profile.skills.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">SKILLS</p>
          <div className="profile-tag-list">{profile.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
        </div>
      )}
    </>
  );

  return (
    <AppShell profile={viewer} active={ownProfile ? "profile" : null} context={context}>
      <div className="profile-social-page">
        <RouteContentMarker route="profile" feature="profile-header" />
        {profile.cover_url && (
          <div className="profile-cover">
            <Image
              src={profile.cover_url}
              alt=""
              fill
              unoptimized
              sizes="(max-width: 700px) 100vw, 640px"
              loading="eager"
              fetchPriority="high"
            />
          </div>
        )}
        <section className="profile-social-identity">
          <div className="profile-social-topline">
            <Avatar name={profile.full_name} src={profile.avatar_url} size="large" />
            <Suspense fallback={<div className="profile-actions" aria-busy="true" />}>
              <ProfileActions
                profile={profile}
                ownProfile={ownProfile}
                relationshipPromise={relationshipPromise}
              />
            </Suspense>
          </div>
          <p className="eyebrow"><span className="eyebrow-mark" /> STUDENT PROFILE{!profile.is_public && <span className="privacy-badge"><LockKeyhole size={12} /> PRIVATE</span>}</p>
          <h1>{profile.full_name}<span className="profile-period">.</span></h1>
          <p className="profile-handle">@{profile.username}</p>
          {(profile.institution_name || profile.course) && <p className="profile-study">{[profile.course, profile.institution_name].filter(Boolean).join(" · ")}</p>}
          {profile.graduation_year && <p className="profile-study">Class of {profile.graduation_year}</p>}
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          <div className="profile-stat-links">
            <Link href={`/profile/${profile.username}?connections=followers`}><ProfileFollowerCount key={`${profile.id}:${profile.followers_count}`} profileId={profile.id} initialCount={profile.followers_count} /><span>Followers</span></Link>
            <Link href={`/profile/${profile.username}?connections=following`}><strong>{profile.following_count}</strong><span>Following</span></Link>
          </div>
        </section>
        {connectionType && connectionsPromise ? (
          <Suspense fallback={<section className="profile-connections" aria-busy="true"><p className="visually-hidden" role="status">Loading connections</p></section>}>
            <ProfileConnections
              connectionsPromise={connectionsPromise}
              username={profile.username}
              connectionType={connectionType}
            />
          </Suspense>
        ) : feedPromise ? (
          <Suspense fallback={<FeedLoadingFallback />}>
            <ProfilePosts feedPromise={feedPromise} userId={user.id} profileId={profile.id} />
          </Suspense>
        ) : null}
      </div>
    </AppShell>
  );
}
