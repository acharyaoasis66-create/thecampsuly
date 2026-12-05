import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { ActionSubmitButton } from "@/app/components/action-submit-button";
import { Avatar } from "@/app/components/avatar";
import { FeedList } from "@/app/components/feed-list";
import { FollowButton } from "@/app/components/follow-button";
import { startDirectMessage } from "@/app/ecosystem-actions";
import { getFeedPage } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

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
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, full_name, institution_name, course, graduation_year, bio, is_public, avatar_url, cover_url, interests, skills, followers_count, following_count")
    .eq("username", username)
    .maybeSingle();
  if (error) throw new Error(`Could not load this profile: ${error.message}`);
  if (!profile) notFound();

  const ownProfile = profile.id === user.id;
  const [{ posts, nextOffset }, relationshipResult, connectionsResult] = await Promise.all([
    getFeedPage("profile", 0, profile.id),
    ownProfile
      ? Promise.resolve({ data: null, error: null })
      : supabase.from("follows").select("status").eq("follower_id", user.id).eq("followed_id", profile.id).maybeSingle(),
    connectionType
      ? supabase.rpc("get_profile_connections", {
        p_profile_id: profile.id,
        p_direction: connectionType,
        p_limit: 50,
        p_offset: 0,
      })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (relationshipResult.error) throw new Error(`Could not load follow status: ${relationshipResult.error.message}`);
  if (connectionsResult.error) throw new Error(`Could not load profile connections: ${connectionsResult.error.message}`);
  if (!ownProfile && !profile.is_public && relationshipResult.data?.status !== "active") notFound();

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
        {profile.cover_url && (
          <div className="profile-cover">
            <Image src={profile.cover_url} alt="" fill unoptimized sizes="(max-width: 700px) 100vw, 640px" />
          </div>
        )}
        <section className="profile-social-identity">
          <div className="profile-social-topline">
            <Avatar name={profile.full_name} src={profile.avatar_url} size="large" />
            {ownProfile ? (
              <Link className="button button-dark profile-edit" href="/onboarding">Edit profile <ArrowUpRight size={15} /></Link>
            ) : (
              <div className="profile-actions">
                {(profile.is_public || relationshipResult.data?.status === "active") && (
                  <form action={startDirectMessage}>
                    <input type="hidden" name="username" value={profile.username} />
                    <ActionSubmitButton className="button button-secondary profile-message" pendingLabel="Opening…">
                      Message
                    </ActionSubmitButton>
                  </form>
                )}
                <FollowButton profileId={profile.id} initialStatus={relationshipResult.data?.status ?? null} />
              </div>
            )}
          </div>
          <p className="eyebrow"><span className="eyebrow-mark" /> STUDENT PROFILE{!profile.is_public && <span className="privacy-badge"><LockKeyhole size={12} /> PRIVATE</span>}</p>
          <h1>{profile.full_name}<span className="profile-period">.</span></h1>
          <p className="profile-handle">@{profile.username}</p>
          {(profile.institution_name || profile.course) && <p className="profile-study">{[profile.course, profile.institution_name].filter(Boolean).join(" · ")}</p>}
          {profile.graduation_year && <p className="profile-study">Class of {profile.graduation_year}</p>}
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          <div className="profile-stat-links">
            <Link href={`/profile/${profile.username}?connections=followers`}><strong>{profile.followers_count}</strong><span>Followers</span></Link>
            <Link href={`/profile/${profile.username}?connections=following`}><strong>{profile.following_count}</strong><span>Following</span></Link>
          </div>
        </section>
        {connectionType ? (
          <section className="profile-connections">
            <div className="profile-section-heading">
              <div><p className="eyebrow">THE PEOPLE AROUND THEM</p><h2>{connectionType === "followers" ? "Followers" : "Following"}</h2></div>
              <Link href={`/profile/${profile.username}`}>Back to posts</Link>
            </div>
            {connectionsResult.data.length > 0 ? connectionsResult.data.map((connection) => (
              <Link className="student-result" href={`/profile/${connection.username}`} key={connection.id}>
                <Avatar name={connection.full_name} src={connection.avatar_url} />
                <span><strong>{connection.full_name}</strong><small>@{connection.username}{connection.institution_name ? ` · ${connection.institution_name}` : ""}</small></span>
                <ArrowUpRight size={15} />
              </Link>
            )) : <p className="explore-empty">No visible connections here yet.</p>}
          </section>
        ) : (
          <>
            <div className="profile-divider"><span>POSTS</span><span>{posts.length} SHOWN</span></div>
            <FeedList
              key={`${profile.id}:${posts.map((post) => post.id).join(",")}`}
              initialPosts={posts}
              initialOffset={nextOffset}
              mode="profile"
              currentUserId={user.id}
              authorId={profile.id}
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
