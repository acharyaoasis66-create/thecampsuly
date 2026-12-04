"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { FeedMode, FeedPost } from "@/lib/social/data";
import { loadMoreFeed } from "../social-actions";
import { PostCard } from "./post-card";

const emptyCopy: Record<Exclude<FeedMode, "profile">, { title: string; text: string; link: string }> = {
  for_you: {
    title: "Make this corner yours.",
    text: "Follow people who make, learn and ask good questions. Your feed grows from real campus conversations, never filler.",
    link: "Find your people",
  },
  following: {
    title: "Your people, in one place.",
    text: "Follow a few students to bring their latest ideas, small wins and questions into your daily scroll.",
    link: "Meet students",
  },
  campus: {
    title: "A little breathing room.",
    text: "Nothing new from your campus just yet. Share a thought or find someone nearby to get the conversation going.",
    link: "Find campus people",
  },
};

function SkeletonPost() {
  return (
    <div className="feed-skeleton" aria-label="Loading another post">
      <div className="skeleton-byline"><span /><div><i /><i /></div></div>
      <i className="skeleton-line" />
      <i className="skeleton-line skeleton-line-short" />
      <div className="skeleton-actions"><i /><i /><i /></div>
    </div>
  );
}

export interface FeedListProps {
  readonly initialPosts: FeedPost[];
  readonly initialOffset: number | null;
  readonly mode: FeedMode;
  readonly currentUserId: string;
  readonly authorId?: string;
}

export function FeedList({
  initialPosts,
  initialOffset,
  mode,
  currentUserId,
  authorId,
}: FeedListProps) {
  const [additionalPosts, setAdditionalPosts] = useState<FeedPost[]>([]);
  const [deletedPostIds, setDeletedPostIds] = useState<Set<string>>(new Set());
  const [nextOffset, setNextOffset] = useState(initialOffset);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);

  const posts = useMemo(() => {
    const seen = new Set<string>();
    return [...initialPosts, ...additionalPosts].filter((post) => {
      if (deletedPostIds.has(post.id) || seen.has(post.id)) return false;
      seen.add(post.id);
      return true;
    });
  }, [additionalPosts, deletedPostIds, initialPosts]);

  const loadNextPage = useCallback(async () => {
    if (loading || nextOffset === null) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadMoreFeed(mode, nextOffset, authorId);
      if ("error" in result) {
        setError(result.error ?? "Could not load more notes.");
      } else {
        setAdditionalPosts((current) => [...current, ...result.posts]);
        setNextOffset(result.nextOffset);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load more notes.");
    } finally {
      setLoading(false);
    }
  }, [authorId, loading, mode, nextOffset]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || nextOffset === null || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadNextPage();
      },
      { rootMargin: "280px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadNextPage, loading, nextOffset]);

  function removePost(postId: string) {
    setDeletedPostIds((current) => new Set(current).add(postId));
  }

  if (posts.length === 0 && !loading && !error) {
    if (mode === "profile") {
      return <p className="profile-empty">Nothing has been shared here yet.</p>;
    }
    const copy = emptyCopy[mode];
    return (
      <section className="empty-feed">
        <div className="empty-number">01<span> / START HERE</span></div>
        <h2>{copy.title}</h2>
        <p>{copy.text}</p>
        <Link href="/explore" className="text-link">{copy.link}</Link>
      </section>
    );
  }

  return (
    <div className="feed-list">
      {posts.some((post) => !post.reaction_summary_available) && (
        <p className="feed-migration-note" role="status">
          The latest reaction options and breakdowns will appear after the social database migration is applied.
        </p>
      )}
      {posts.map((post, index) => (
        <PostCard
          key={post.id}
          initialPost={post}
          currentUserId={currentUserId}
          onDeleted={removePost}
          prioritizeMedia={index === 0}
        />
      ))}
      {error && (
        <div className="feed-retry" role="alert">
          <p>{error}</p>
          <button className="text-button" type="button" onClick={loadNextPage}>Try again</button>
        </div>
      )}
      {loading && <><SkeletonPost /><SkeletonPost /></>}
      {nextOffset !== null && !loading && (
        <button className="load-more-button" type="button" onClick={loadNextPage}>Load more notes</button>
      )}
      <div className="feed-sentinel" ref={sentinelRef} aria-hidden="true" />
      {posts.length > 0 && nextOffset === null && <p className="feed-endmark">YOU’RE CAUGHT UP FOR NOW.</p>}
    </div>
  );
}
