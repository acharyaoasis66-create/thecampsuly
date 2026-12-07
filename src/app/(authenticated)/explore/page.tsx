import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { Avatar } from "@/app/components/avatar";
import { ExploreLeadCard } from "@/app/components/explore-lead-card";
import { FeedLoadingFallback } from "@/app/components/feed-list";
import { RouteContentMarker } from "@/app/components/route-content-marker";
import { getFeedPage, type FeedPage } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { measureServerOperation } from "@/lib/performance/server";

type SearchParams = { q?: string; topic?: string };
type AuthenticatedContext = Awaited<ReturnType<typeof getAuthenticatedAppContext>>;

function postSummary(content: string, postType: string) {
  return content.trim() || `${postType} post`;
}

function loadTrendingTopics(supabase: AuthenticatedContext["supabase"]) {
  return measureServerOperation(
    "explore",
    "topics.trending",
    "parallel",
    () => supabase.rpc("get_trending_topics", { p_limit: 12 }),
    (result) => Boolean(result.error),
  );
}

async function loadRecommendations({
  supabase,
  user,
  profile,
}: Pick<AuthenticatedContext, "supabase" | "user" | "profile">) {
  const [followsResult, studentsResult] = await Promise.all([
    measureServerOperation(
      "explore",
      "suggestions.followed_ids",
      "parallel",
      () => supabase.from("follows")
        .select("followed_id")
        .eq("follower_id", user.id)
        .eq("status", "active"),
      (result) => Boolean(result.error),
    ),
    measureServerOperation(
      "explore",
      "suggestions.profiles",
      "parallel",
      () => supabase.from("profiles")
        .select("id, username, full_name, institution_name, avatar_url, followers_count")
        .eq("is_public", true)
        .neq("id", user.id)
        .order("followers_count", { ascending: false })
        .limit(12),
      (result) => Boolean(result.error),
    ),
  ]);
  if (followsResult.error || studentsResult.error) return { status: "unavailable" as const };

  const followedIds = new Set(followsResult.data.map((follow) => follow.followed_id));
  const students = studentsResult.data
    .filter((student) => !followedIds.has(student.id))
    .sort((left, right) => {
      const leftMatch = profile.institution_name && left.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
      const rightMatch = profile.institution_name && right.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
      return rightMatch - leftMatch || right.followers_count - left.followers_count;
    })
    .slice(0, 8);

  return { status: "ready" as const, students };
}

async function loadSearchResults({
  supabase,
  user,
  query,
}: Pick<AuthenticatedContext, "supabase" | "user"> & { query: string }) {
  const [studentResult, postResult, campusResult] = await Promise.all([
    measureServerOperation(
      "explore",
      "search.profiles",
      "parallel",
      () => supabase.from("profiles")
        .select("id, username, full_name, institution_name, avatar_url")
        .eq("is_public", true)
        .neq("id", user.id)
        .textSearch("search_document", query, { type: "websearch", config: "simple" })
        .limit(10),
      (result) => Boolean(result.error),
    ),
    measureServerOperation(
      "explore",
      "search.posts",
      "parallel",
      () => supabase.from("posts")
        .select("id, author_id, post_type, content, created_at")
        .textSearch("search_document", query, { type: "websearch", config: "simple" })
        .order("created_at", { ascending: false })
        .limit(12),
      (result) => Boolean(result.error),
    ),
    measureServerOperation(
      "explore",
      "search.campuses",
      "parallel",
      () => supabase.from("profiles")
        .select("institution_name")
        .eq("is_public", true)
        .ilike("institution_name", `%${query}%`)
        .limit(30),
      (result) => Boolean(result.error),
    ),
  ]);
  if (studentResult.error) throw new Error(`Student search failed: ${studentResult.error.message}`);
  if (postResult.error) throw new Error(`Post search failed: ${postResult.error.message}`);
  if (campusResult.error) throw new Error(`Campus search failed: ${campusResult.error.message}`);

  const authorIds = [...new Set(postResult.data.map((post) => post.author_id))];
  const authorResult = authorIds.length
    ? await measureServerOperation(
      "explore",
      "profiles.post_authors",
      "sequential",
      () => supabase.from("profiles")
        .select("id, username, full_name, institution_name")
        .in("id", authorIds),
      (result) => Boolean(result.error),
    )
    : { data: [], error: null };
  if (authorResult.error) throw new Error(`Could not load post authors: ${authorResult.error.message}`);

  return {
    students: studentResult.data,
    posts: postResult.data,
    campuses: [...new Set(campusResult.data.map((row) => row.institution_name).filter((name): name is string => Boolean(name)))],
    authors: new Map(authorResult.data.map((author) => [author.id, author])),
  };
}

async function loadTopicResults({
  supabase,
  topic,
}: Pick<AuthenticatedContext, "supabase"> & { topic: string }) {
  const { data: topicRows, error: topicError } = await measureServerOperation(
    "explore",
    "topic.post_ids",
    "parallel",
    () => supabase.from("post_topics")
      .select("post_id")
      .eq("topic", topic)
      .order("created_at", { ascending: false })
      .limit(40),
    (result) => Boolean(result.error),
  );
  if (topicError) throw new Error(`Could not load topic posts: ${topicError.message}`);

  const postIds = [...new Set(topicRows.map((row) => row.post_id))];
  const postsResult = postIds.length
    ? await measureServerOperation(
      "explore",
      "topic.posts",
      "sequential",
      () => supabase.from("posts")
        .select("id, author_id, post_type, content, created_at")
        .in("id", postIds)
        .order("created_at", { ascending: false }),
      (result) => Boolean(result.error),
    )
    : { data: [], error: null };
  if (postsResult.error) throw new Error(`Could not load topic posts: ${postsResult.error.message}`);

  const authorIds = [...new Set(postsResult.data.map((post) => post.author_id))];
  const authorsResult = authorIds.length
    ? await measureServerOperation(
      "explore",
      "profiles.post_authors",
      "sequential",
      () => supabase.from("profiles")
        .select("id, username, full_name, institution_name")
        .in("id", authorIds),
      (result) => Boolean(result.error),
    )
    : { data: [], error: null };
  if (authorsResult.error) throw new Error(`Could not load post authors: ${authorsResult.error.message}`);

  return {
    posts: postsResult.data,
    authors: new Map(authorsResult.data.map((author) => [author.id, author])),
  };
}

async function TrendingTopicStrip({
  topicsPromise,
}: {
  topicsPromise: ReturnType<typeof loadTrendingTopics>;
}) {
  const { data, error } = await topicsPromise;
  if (error) return <p className="explore-empty" role="status">Trending topics are temporarily unavailable.</p>;
  if (data.length === 0) return null;

  return (
    <nav className="explore-topic-strip" aria-label="Trending topics">
      {data.slice(0, 5).map((item) => (
        <Link className="explore-topic-link" href={`/explore?topic=${encodeURIComponent(item.topic)}`} key={item.topic}>
          #{item.topic}
        </Link>
      ))}
    </nav>
  );
}

async function ExploreFeed({
  feedPromise,
}: {
  feedPromise: Promise<FeedPage>;
}) {
  const feed = await feedPromise;
  return (
    <>
      <RouteContentMarker route="explore" feature="discovery-feed" />
      <RouteContentMarker route="explore" feature="discovery-rows" stage="primary-complete" />
      {feed.posts[0] && <ExploreLeadCard post={feed.posts[0]} mediaPromise={feed.mediaPromise} />}
      {feed.posts.length > 1 && (
        <section className="explore-result-section">
          <h3>More from the student feed</h3>
          {feed.posts.slice(1, 6).map((post) => (
            <Link className="post-search-result" href={`/post/${post.id}`} key={post.id} prefetch={false}>
              <span className="eyebrow">@{post.author_username} · {post.post_type.toUpperCase()}</span>
              <strong>{post.content || `${post.post_type} post`}</strong>
            </Link>
          ))}
        </section>
      )}
      {feed.posts.length === 0 && <p className="explore-empty">As students share more, discovery will grow with them. No sample content lives here.</p>}
    </>
  );
}

async function ExploreRecommendations({
  recommendationsPromise,
  compact = false,
}: {
  recommendationsPromise: ReturnType<typeof loadRecommendations>;
  compact?: boolean;
}) {
  const recommendations = await recommendationsPromise;
  if (recommendations.status === "unavailable") {
    return <p className="explore-empty" role="status">Student recommendations are temporarily unavailable.</p>;
  }
  const students = compact ? recommendations.students.slice(0, 4) : recommendations.students;
  if (students.length === 0) return null;

  return compact ? (
    <div className="context-note context-rule">
      <p className="eyebrow">A FEW STUDENTS TO KNOW</p>
      {students.map((student) => (
        <Link className="suggested-student" href={`/profile/${student.username}`} key={student.id} prefetch={false}>
          <span><strong>{student.full_name}</strong><small>@{student.username}</small></span>
          <ArrowUpRight size={14} />
        </Link>
      ))}
    </div>
  ) : (
    <section className="explore-result-section">
      <h3>Students worth knowing</h3>
      {students.map((student) => (
        <Link className="student-result" href={`/profile/${student.username}`} key={student.id} prefetch={false}>
          <Avatar name={student.full_name} src={student.avatar_url} />
          <span><strong>{student.full_name}</strong><small>@{student.username}{student.institution_name ? ` · ${student.institution_name}` : ""}</small></span>
          <ArrowUpRight size={15} />
        </Link>
      ))}
    </section>
  );
}

async function ExploreContext({
  topicsPromise,
  recommendationsPromise,
}: {
  topicsPromise: ReturnType<typeof loadTrendingTopics>;
  recommendationsPromise: ReturnType<typeof loadRecommendations> | null;
}) {
  const topicsResult = await topicsPromise;
  if (topicsResult.error) {
    return <p className="context-note" role="status">Trending topics are temporarily unavailable.</p>;
  }
  return (
    <>
      {topicsResult.data.length > 0 && (
        <div className="context-note">
          <p className="eyebrow">REAL CONVERSATIONS</p>
          <h2>Topics students are writing about</h2>
          <ul className="context-topic-list">
            {topicsResult.data.slice(0, 8).map((item) => (
              <li key={item.topic}>
                <Link href={`/explore?topic=${encodeURIComponent(item.topic)}`}>#{item.topic}</Link>
                <span>{item.posts_count} posts</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {recommendationsPromise && (
        <Suspense fallback={<p className="context-note" aria-busy="true">Finding students to know…</p>}>
          <ExploreRecommendations recommendationsPromise={recommendationsPromise} compact />
        </Suspense>
      )}
    </>
  );
}

async function ExploreSearchContent({
  searchPromise,
  query,
}: {
  searchPromise: ReturnType<typeof loadSearchResults>;
  query: string;
}) {
  const { students, posts, campuses, authors } = await searchPromise;
  return (
    <div className="explore-results">
      <RouteContentMarker route="explore" feature="search-results" />
      <RouteContentMarker route="explore" feature="search-results" stage="primary-complete" />
      <div className="explore-section-heading"><h2>Results for “{query}”</h2></div>
      {students.length > 0 && (
        <section className="explore-result-section">
          <h3>Students <span>{students.length}</span></h3>
          {students.map((student) => (
            <Link className="student-result" href={`/profile/${student.username}`} key={student.id} prefetch={false}>
              <Avatar name={student.full_name} src={student.avatar_url} />
              <span><strong>{student.full_name}</strong><small>@{student.username}{student.institution_name ? ` · ${student.institution_name}` : ""}</small></span>
              <ArrowUpRight size={15} />
            </Link>
          ))}
        </section>
      )}
      {posts.length > 0 && (
        <section className="explore-result-section">
          <h3>Posts <span>{posts.length}</span></h3>
          {posts.map((post) => {
            const author = authors.get(post.author_id);
            if (!author) return null;
            return (
              <Link className="post-search-result" href={`/post/${post.id}`} key={post.id} prefetch={false}>
                <span className="eyebrow">{post.post_type.toUpperCase()} · @{author.username}</span>
                <strong>{postSummary(post.content, post.post_type)}</strong>
                <small>{author.full_name}{author.institution_name ? ` · ${author.institution_name}` : ""}</small>
              </Link>
            );
          })}
        </section>
      )}
      {campuses.length > 0 && (
        <section className="explore-result-section">
          <h3>Campuses <span>{campuses.length}</span></h3>
          {campuses.map((campus) => (
            <Link className="campus-result" href={`/explore?q=${encodeURIComponent(campus)}`} key={campus} prefetch={false}>
              <span>{campus}</span><ArrowUpRight size={15} />
            </Link>
          ))}
        </section>
      )}
      {students.length === 0 && posts.length === 0 && campuses.length === 0 && (
        <p className="explore-empty">No matches found. Try a name, a subject, or a campus.</p>
      )}
    </div>
  );
}

async function ExploreTopicContent({
  topicPromise,
}: {
  topicPromise: ReturnType<typeof loadTopicResults>;
}) {
  const { posts, authors } = await topicPromise;
  return (
    <div className="explore-results">
      <RouteContentMarker route="explore" feature="topic-results" />
      <RouteContentMarker route="explore" feature="topic-results" stage="primary-complete" />
      <section className="explore-result-section">
        <h3>Recent posts <span>{posts.length}</span></h3>
        {posts.map((post) => {
          const author = authors.get(post.author_id);
          if (!author) return null;
          return (
            <Link className="post-search-result" href={`/post/${post.id}`} key={post.id} prefetch={false}>
              <span className="eyebrow">@{author.username} · {post.post_type.toUpperCase()}</span>
              <strong>{postSummary(post.content, post.post_type)}</strong>
            </Link>
          );
        })}
        {posts.length === 0 && <p className="explore-empty">No visible posts use this topic yet.</p>}
      </section>
    </div>
  );
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100) ?? "";
  const topic = params.topic?.trim().toLowerCase().replace(/^#/, "").slice(0, 40) ?? "";
  const { supabase, user, profile } = await getAuthenticatedAppContext();
  const topicsPromise = loadTrendingTopics(supabase);
  const recommendationsPromise = !query && !topic
    ? loadRecommendations({ supabase, user, profile })
    : null;
  const feedPromise = !query && !topic
    ? getFeedPage("for_you", 0, undefined, 6, "explore", false, true)
    : null;
  const searchPromise = query
    ? loadSearchResults({ supabase, user, query })
    : null;
  const topicPromise = topic && !query
    ? loadTopicResults({ supabase, topic })
    : null;

  return (
    <AppShell
      profile={profile}
      active="explore"
      context={(
        <Suspense fallback={<p className="context-note" aria-busy="true">Loading discovery…</p>}>
          <ExploreContext topicsPromise={topicsPromise} recommendationsPromise={recommendationsPromise} />
        </Suspense>
      )}
    >
      <header className="explore-header">
        <p className="eyebrow"><span className="eyebrow-mark" /> LOOK AROUND</p>
        <h1>There&apos;s more<br /><em>out there.</em></h1>
        <form className="explore-search" action="/explore" role="search">
          <Search size={18} />
          <label className="visually-hidden" htmlFor="explore-query">Search students, posts and campuses</label>
          <input id="explore-query" name="q" maxLength={100} defaultValue={query} placeholder="Students, posts, campuses…" />
          <button type="submit">Search</button>
        </form>
        {topic && <p className="explore-topic-heading">Posts tagged <strong>#{topic}</strong></p>}
      </header>

      {query ? (
        <Suspense fallback={<div className="explore-results" aria-busy="true"><p className="explore-empty">Searching Campusly…</p></div>}>
          {searchPromise && <ExploreSearchContent searchPromise={searchPromise} query={query} />}
        </Suspense>
      ) : topic ? (
        <Suspense fallback={<div className="explore-results" aria-busy="true"><p className="explore-empty">Finding recent posts…</p></div>}>
          {topicPromise && <ExploreTopicContent topicPromise={topicPromise} />}
        </Suspense>
      ) : (
        <div className="explore-results">
          <Suspense fallback={<div className="explore-topic-strip" aria-busy="true" />}>
            <TrendingTopicStrip topicsPromise={topicsPromise} />
          </Suspense>
          <Suspense fallback={<FeedLoadingFallback />}>
            {feedPromise && <ExploreFeed feedPromise={feedPromise} />}
          </Suspense>
          {recommendationsPromise && (
            <Suspense fallback={<p className="explore-empty" aria-busy="true">Finding students to know…</p>}>
              <ExploreRecommendations recommendationsPromise={recommendationsPromise} />
            </Suspense>
          )}
        </div>
      )}
    </AppShell>
  );
}
