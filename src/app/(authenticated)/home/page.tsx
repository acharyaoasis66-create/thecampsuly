import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { FeedList } from "@/app/components/feed-list";
import { getFeedPage, type FeedMode } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

const feedModes: { id: Exclude<FeedMode, "profile">; label: string }[] = [
  { id: "for_you", label: "For you" },
  { id: "following", label: "Following" },
  { id: "campus", label: "Campus" },
];

export interface HomePageProps {
  searchParams: Promise<{ profile?: string; feed?: string }>;
}

export default async function HomePage({
  searchParams,
}: HomePageProps) {
  const { profile: profileStatus, feed: requestedFeed } = await searchParams;
  const mode: Exclude<FeedMode, "profile"> = feedModes.some((feed) => feed.id === requestedFeed)
    ? requestedFeed as Exclude<FeedMode, "profile">
    : "for_you";
  const { supabase, user, profile } = await getAuthenticatedAppContext();
  const [{ posts, nextOffset }, topicsResult, followsResult, suggestionsResult] = await Promise.all([
    getFeedPage(mode),
    supabase.rpc("get_trending_topics", { p_limit: 5 }),
    supabase.from("follows").select("followed_id").eq("follower_id", user.id).eq("status", "active"),
    supabase.from("profiles")
      .select("id, username, full_name, institution_name, course, avatar_url, followers_count")
      .eq("is_public", true)
      .neq("id", user.id)
      .order("followers_count", { ascending: false })
      .limit(8),
  ]);

  if (topicsResult.error) throw new Error(`Could not load trending topics: ${topicsResult.error.message}`);
  if (followsResult.error) throw new Error(`Could not load the students you follow: ${followsResult.error.message}`);
  if (suggestionsResult.error) throw new Error(`Could not load suggested students: ${suggestionsResult.error.message}`);

  const followedIds = new Set(followsResult.data.map((follow) => follow.followed_id));
  const suggestions = suggestionsResult.data
    .filter((candidate) => !followedIds.has(candidate.id))
    .sort((left, right) => {
      const leftMatch = profile.institution_name && left.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
      const rightMatch = profile.institution_name && right.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
      return rightMatch - leftMatch || right.followers_count - left.followers_count;
    })
    .slice(0, 3);

  const context = (
    <>
      <div className="context-note">
        <p className="eyebrow">YOUR DETAILS</p>
        <h2>{profile.institution_name || "Your campus, your call."}</h2>
        <p>{profile.course || "Add your field of study when you’re ready."}</p>
      </div>
      {topicsResult.data.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">ON THE CAMPUS PAGE</p>
          <ul className="context-topic-list">
            {topicsResult.data.map((topic) => (
              <li key={topic.topic}>
                <Link href={`/explore?topic=${encodeURIComponent(topic.topic)}`}>#{topic.topic}</Link>
                <span>{topic.posts_count} notes</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">STUDENTS TO KNOW</p>
          {suggestions.map((student) => (
            <Link className="suggested-student" href={`/profile/${student.username}`} key={student.id}>
              <span><strong>{student.full_name}</strong><small>@{student.username}</small></span>
              <ArrowUpRight size={14} />
            </Link>
          ))}
          <Link className="context-link" href="/explore">Meet more students <ArrowUpRight size={14} /></Link>
        </div>
      )}
    </>
  );
  const editionDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <AppShell profile={profile} active="home" context={context}>
      {profileStatus === "updated" && (
        <p className="success-banner" role="status">
          Your profile is saved. <Link href="/home">Dismiss</Link>
        </p>
      )}
      <header className="feed-header">
        <div>
          <p className="eyebrow"><span className="eyebrow-mark" /> THE STUDENT EDITION</p>
          <h1>Today’s Edition</h1>
        </div>
        <span className="feed-edition">{editionDate}<br />{profile.institution_name || "YOUR CAMPUS"}</span>
      </header>
      <nav className="feed-tabs" aria-label="Feed selection">
        {feedModes.map((feed) => (
          <Link
            className={`feed-tab${mode === feed.id ? " is-selected" : ""}`}
            href={`/home?feed=${feed.id}`}
            key={feed.id}
            aria-current={mode === feed.id ? "page" : undefined}
          >
            {feed.label}
          </Link>
        ))}
      </nav>
      <FeedList
        key={`${mode}:${posts.map((post) => post.id).join(",")}`}
        initialPosts={posts}
        initialOffset={nextOffset}
        mode={mode}
        currentUserId={user.id}
      />
      <footer className="feed-footer">A GOOD PLACE TO BEGIN. A BETTER PLACE TO BELONG.</footer>
    </AppShell>
  );
}
