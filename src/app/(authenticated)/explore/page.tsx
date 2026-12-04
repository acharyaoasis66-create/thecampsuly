import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { Avatar } from "@/app/components/avatar";
import { ExploreLeadCard } from "@/app/components/explore-lead-card";
import { getFeedPage } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

type SearchParams = { q?: string; topic?: string };

function postSummary(content: string, postType: string) {
  return content.trim() || `${postType} post`;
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
  const suggestionsPromise = !query && !topic
    ? Promise.all([
      supabase.from("follows")
        .select("followed_id")
        .eq("follower_id", user.id)
        .eq("status", "active"),
      supabase.from("profiles")
        .select("id, username, full_name, institution_name, course, avatar_url, followers_count")
        .eq("is_public", true)
        .neq("id", user.id)
        .order("followers_count", { ascending: false })
        .limit(12),
    ])
    : Promise.resolve(null);
  const searchPromise = query
    ? Promise.all([
      supabase.from("profiles")
        .select("id, username, full_name, institution_name, course, avatar_url, followers_count")
        .eq("is_public", true)
        .neq("id", user.id)
        .textSearch("search_document", query, { type: "websearch", config: "simple" })
        .limit(10),
      supabase.from("posts")
        .select("id, author_id, post_type, content, created_at")
        .textSearch("search_document", query, { type: "websearch", config: "simple" })
        .order("created_at", { ascending: false })
        .limit(12),
      supabase.from("profiles")
        .select("institution_name")
        .eq("is_public", true)
        .ilike("institution_name", `%${query}%`)
        .limit(30),
    ])
    : Promise.resolve(null);
  const topicRowsPromise = topic && !query
    ? supabase.from("post_topics")
      .select("post_id")
      .eq("topic", topic)
      .order("created_at", { ascending: false })
      .limit(40)
    : Promise.resolve(null);
  const feedPromise = query || topic ? Promise.resolve(null) : getFeedPage("for_you", 0, undefined, 6);
  const [topicsResult, suggestionResults, searchResults, topicRowsResult, feed] = await Promise.all([
    supabase.rpc("get_trending_topics", { p_limit: 12 }),
    suggestionsPromise,
    searchPromise,
    topicRowsPromise,
    feedPromise,
  ]);
  if (topicsResult.error) throw new Error(`Could not load trending topics: ${topicsResult.error.message}`);

  let suggestedStudents: Array<{
    id: string;
    username: string;
    full_name: string;
    institution_name: string | null;
    course: string | null;
    avatar_url: string | null;
    followers_count: number;
  }> = [];
  if (suggestionResults) {
    const [followsResult, studentsResult] = suggestionResults;
    if (followsResult.error) throw new Error(`Could not load your following list: ${followsResult.error.message}`);
    if (studentsResult.error) throw new Error(`Could not load student recommendations: ${studentsResult.error.message}`);
    const followedIds = new Set(followsResult.data.map((follow) => follow.followed_id));
    suggestedStudents = studentsResult.data
      .filter((student) => !followedIds.has(student.id))
      .sort((left, right) => {
        const leftMatch = profile.institution_name && left.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
        const rightMatch = profile.institution_name && right.institution_name?.toLowerCase() === profile.institution_name.toLowerCase() ? 1 : 0;
        return rightMatch - leftMatch || right.followers_count - left.followers_count;
      })
      .slice(0, 8);
  }

  let studentMatches: typeof suggestedStudents = [];
  let postMatches: { id: string; author_id: string; post_type: string; content: string; created_at: string }[] = [];
  let campusMatches: string[] = [];
  if (searchResults) {
    const [studentResult, postResult, campusResult] = searchResults;
    if (studentResult.error) throw new Error(`Student search failed: ${studentResult.error.message}`);
    if (postResult.error) throw new Error(`Post search failed: ${postResult.error.message}`);
    if (campusResult.error) throw new Error(`Campus search failed: ${campusResult.error.message}`);
    studentMatches = studentResult.data;
    postMatches = postResult.data;
    campusMatches = [...new Set(campusResult.data.map((row) => row.institution_name).filter((name): name is string => Boolean(name)))];
  }

  let topicPostMatches: typeof postMatches = [];
  if (topicRowsResult) {
    const { data: topicRows, error: topicError } = topicRowsResult;
    if (topicError) throw new Error(`Could not load topic posts: ${topicError.message}`);
    const postIds = [...new Set(topicRows.map((row) => row.post_id))];
    if (postIds.length > 0) {
      const { data, error } = await supabase
        .from("posts")
        .select("id, author_id, post_type, content, created_at")
        .in("id", postIds)
        .order("created_at", { ascending: false });
      if (error) throw new Error(`Could not load topic posts: ${error.message}`);
      topicPostMatches = data;
    }
  }

  const displayedPosts = query ? postMatches : topicPostMatches;
  const authorIds = [...new Set(displayedPosts.map((post) => post.author_id))];
  const authorResult = authorIds.length
    ? await supabase.from("profiles")
      .select("id, username, full_name, avatar_url, institution_name")
      .in("id", authorIds)
    : { data: [], error: null };
  if (authorResult.error) throw new Error(`Could not load post authors: ${authorResult.error.message}`);
  const authorById = new Map(authorResult.data.map((author) => [author.id, author]));

  const context = (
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
      {!query && !topic && suggestedStudents.length > 0 && (
        <div className="context-note context-rule">
          <p className="eyebrow">A FEW STUDENTS TO KNOW</p>
          {suggestedStudents.slice(0, 4).map((student) => (
            <Link className="suggested-student" href={`/profile/${student.username}`} key={student.id}>
              <span><strong>{student.full_name}</strong><small>@{student.username}</small></span>
              <ArrowUpRight size={14} />
            </Link>
          ))}
        </div>
      )}
    </>
  );

  return (
    <AppShell profile={profile} active="explore" context={context}>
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
        <div className="explore-results">
          <div className="explore-section-heading"><h2>Results for “{query}”</h2></div>
          {studentMatches.length > 0 && (
            <section className="explore-result-section">
              <h3>Students <span>{studentMatches.length}</span></h3>
              {studentMatches.map((student) => (
                <Link className="student-result" href={`/profile/${student.username}`} key={student.id}>
                  <Avatar name={student.full_name} src={student.avatar_url} />
                  <span><strong>{student.full_name}</strong><small>@{student.username}{student.institution_name ? ` · ${student.institution_name}` : ""}</small></span>
                  <ArrowUpRight size={15} />
                </Link>
              ))}
            </section>
          )}
          {postMatches.length > 0 && (
            <section className="explore-result-section">
              <h3>Posts <span>{postMatches.length}</span></h3>
              {postMatches.map((post) => {
                const author = authorById.get(post.author_id);
                if (!author) return null;
                return (
                  <Link className="post-search-result" href={`/post/${post.id}`} key={post.id}>
                    <span className="eyebrow">{post.post_type.toUpperCase()} · @{author.username}</span>
                    <strong>{postSummary(post.content, post.post_type)}</strong>
                    <small>{author.full_name}{author.institution_name ? ` · ${author.institution_name}` : ""}</small>
                  </Link>
                );
              })}
            </section>
          )}
          {campusMatches.length > 0 && (
            <section className="explore-result-section">
              <h3>Campuses <span>{campusMatches.length}</span></h3>
              {campusMatches.map((campus) => (
                <Link className="campus-result" href={`/explore?q=${encodeURIComponent(campus)}`} key={campus}>
                  <span>{campus}</span><ArrowUpRight size={15} />
                </Link>
              ))}
            </section>
          )}
          {studentMatches.length === 0 && postMatches.length === 0 && campusMatches.length === 0 && (
            <p className="explore-empty">No matches found. Try a name, a subject, or a campus.</p>
          )}
        </div>
      ) : topic ? (
        <div className="explore-results">
          <section className="explore-result-section">
            <h3>Recent posts <span>{displayedPosts.length}</span></h3>
            {displayedPosts.map((post) => {
              const author = authorById.get(post.author_id);
              if (!author) return null;
              return (
                <Link className="post-search-result" href={`/post/${post.id}`} key={post.id}>
                  <span className="eyebrow">@{author.username} · {post.post_type.toUpperCase()}</span>
                  <strong>{postSummary(post.content, post.post_type)}</strong>
                </Link>
              );
            })}
            {displayedPosts.length === 0 && <p className="explore-empty">No visible posts use this topic yet.</p>}
          </section>
        </div>
      ) : (
        <div className="explore-results">
          {topicsResult.data.length > 0 && (
            <nav className="explore-topic-strip" aria-label="Trending topics">
              {topicsResult.data.slice(0, 5).map((item) => (
                <Link className="explore-topic-link" href={`/explore?topic=${encodeURIComponent(item.topic)}`} key={item.topic}>
                  #{item.topic}
                </Link>
              ))}
            </nav>
          )}
          {feed?.posts[0] && <ExploreLeadCard post={feed.posts[0]} />}
          {topicsResult.data.length > 5 && (
            <section className="explore-result-section">
              <h3>More topics from students</h3>
              <div className="topic-chip-list">
                {topicsResult.data.slice(5).map((item) => (
                  <Link className="topic-chip" href={`/explore?topic=${encodeURIComponent(item.topic)}`} key={item.topic}>
                    <strong>#{item.topic}</strong><small>{item.posts_count} posts this week</small>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {suggestedStudents.length > 0 && (
            <section className="explore-result-section">
              <h3>Students worth knowing</h3>
              {suggestedStudents.map((student) => (
                <Link className="student-result" href={`/profile/${student.username}`} key={student.id}>
                  <Avatar name={student.full_name} src={student.avatar_url} />
                  <span><strong>{student.full_name}</strong><small>@{student.username}{student.institution_name ? ` · ${student.institution_name}` : ""}</small></span>
                  <ArrowUpRight size={15} />
                </Link>
              ))}
            </section>
          )}
          {feed && feed.posts.length > 1 && (
            <section className="explore-result-section">
              <h3>More from the student feed</h3>
              {feed.posts.slice(1, 6).map((post) => (
                <Link className="post-search-result" href={`/post/${post.id}`} key={post.id}>
                  <span className="eyebrow">@{post.author_username} · {post.post_type.toUpperCase()}</span>
                  <strong>{post.content || `${post.post_type} post`}</strong>
                </Link>
              ))}
            </section>
          )}
          {topicsResult.data.length === 0 && suggestedStudents.length === 0 && (!feed || feed.posts.length === 0) && (
            <p className="explore-empty">As students share more, discovery will grow with them. No sample content lives here.</p>
          )}
        </div>
      )}
    </AppShell>
  );
}
