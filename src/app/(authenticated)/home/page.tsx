import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { FeedList, FeedLoadingFallback } from "@/app/components/feed-list";
import { FeedModeTabs } from "@/app/components/feed-mode-tabs";
import { getFeedPage, type FeedMode, type FeedPage } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { measureServerOperation } from "@/lib/performance/server";

const feedModes: { id: Exclude<FeedMode, "profile">; label: string }[] = [
  { id: "for_you", label: "For you" },
  { id: "following", label: "Following" },
  { id: "campus", label: "Campus" },
];

type HomeContextInput = Awaited<ReturnType<typeof getAuthenticatedAppContext>> & { route: string };

async function loadHomeContext({ supabase, user, profile, route }: HomeContextInput) {
  const [topicsResult, followsResult, suggestionsResult] = await Promise.all([
    measureServerOperation(
      route,
      "topics.trending",
      "parallel",
      () => supabase.rpc("get_trending_topics", { p_limit: 5 }),
      (result) => Boolean(result.error),
    ),
    measureServerOperation(
      route,
      "follows.active_list",
      "parallel",
      () => supabase.from("follows").select("followed_id").eq("follower_id", user.id).eq("status", "active"),
      (result) => Boolean(result.error),
    ),
    measureServerOperation(
      route,
      "profiles.suggestions",
      "parallel",
      () => supabase.from("profiles")
        .select("id, username, full_name, institution_name, followers_count")
        .eq("is_public", true)
        .neq("id", user.id)
        .order("followers_count", { ascending: false })
        .limit(8),
      (result) => Boolean(result.error),
    ),
  ]);
  if (topicsResult.error || followsResult.error || suggestionsResult.error) {
    return { status: "unavailable" as const };
  }

  const followedIds = new Set(followsResult.data.map((follow) => follow.followed_id));
  const suggestions = suggestionsResult.data
    .filter((candidate) => !followedIds.has(candidate.id))
    .sort((left, right) => {
      const leftMatch = profile.institution_name && left.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
      const rightMatch = profile.institution_name && right.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
      return rightMatch - leftMatch || right.followers_count - left.followers_count;
    })
    .slice(0, 3);

  return { status: "ready" as const, topics: topicsResult.data, suggestions };
}

async function HomeContext({
  dataPromise,
  profile,
}: {
  dataPromise: ReturnType<typeof loadHomeContext>;
  profile: HomeContextInput["profile"];
}) {
  const data = await dataPromise;
  if (data.status === "unavailable") {
    return <p className="context-note" role="status">Campus suggestions are temporarily unavailable.</p>;
  }

  return (
    <>
      <div className="context-note">
        <p className="eyebrow">YOUR DETAILS</p>
        <h2>{profile.institution_name || "Your campus, your call."}</h2>
        <p>{profile.course || "Add your field of study when you’re ready."}</p>
      </div>
      {data.topics.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">ON THE CAMPUS PAGE</p>
          <ul className="context-topic-list">
            {data.topics.map((topic) => (
              <li key={topic.topic}>
                <Link href={`/explore?topic=${encodeURIComponent(topic.topic)}`}>#{topic.topic}</Link>
                <span>{topic.posts_count} posts</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {data.suggestions.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">STUDENTS TO KNOW</p>
          {data.suggestions.map((student) => (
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
}

async function HomeFeed({
  feedPromise,
  mode,
  userId,
  hasInstitution,
}: {
  feedPromise: Promise<FeedPage>;
  mode: Exclude<FeedMode, "profile">;
  userId: string;
  hasInstitution: boolean;
}) {
  const { posts, nextOffset, reactionSummaryPromise, mediaPromise } = await feedPromise;
  return (
    <FeedList
      key={`${mode}:${posts.map((post) => post.id).join(",")}`}
      initialPosts={posts}
      initialOffset={nextOffset}
      mode={mode}
      currentUserId={userId}
      includeOwnPendingPost={mode === "campus" && hasInstitution}
      reactionSummaryPromise={reactionSummaryPromise}
      mediaPromise={mediaPromise}
    />
  );
}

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
  const route = mode === "for_you" ? "home" : mode;
  const feedPromise = getFeedPage(mode, 0, undefined, undefined, route, true, true);
  const contextPromise = loadHomeContext({ supabase, user, profile, route });

  return (
    <AppShell
      profile={profile}
      active="home"
      context={(
        <Suspense fallback={<p className="context-note" aria-busy="true">Loading campus details…</p>}>
          <HomeContext dataPromise={contextPromise} profile={profile} />
        </Suspense>
      )}
    >
      {profileStatus === "updated" && (
        <p className="success-banner" role="status">
          Your profile is saved. <Link href="/home">Dismiss</Link>
        </p>
      )}
      <header className="feed-header">
        <div>
          <p className="eyebrow"><span className="eyebrow-mark" /> YOUR CAMPUS, RIGHT NOW</p>
          <h1>The Commons</h1>
        </div>
        <span className="feed-edition">A PLACE<br />TO FIND YOUR PEOPLE</span>
      </header>
      <FeedModeTabs mode={mode} />
      <Suspense fallback={<FeedLoadingFallback />}>
        <HomeFeed
          feedPromise={feedPromise}
          mode={mode}
          userId={user.id}
          hasInstitution={Boolean(profile.institution_name)}
        />
      </Suspense>
      <footer className="feed-footer">A GOOD PLACE TO BEGIN. A BETTER PLACE TO BELONG.</footer>
    </AppShell>
  );
}
