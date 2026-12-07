"use client";

import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { FeedMediaLoad, FeedMode, FeedPost, FeedReactionSummaryLoad } from "@/lib/social/data";
import { loadMoreFeed } from "../social-actions";
import { recordRouteContentStage } from "./performance-metrics";
import { PostCard } from "./post-card";

type PendingPostPreview = {
  temporaryId: string;
  persistedId?: string;
  authorId: string;
  content: string;
  postType: string;
  mediaUrls: string[];
  linkUrl: string;
  pollOptions: string[];
  audience: "public" | "followers";
  status: "publishing" | "published";
};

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

function FeedReactionSummaryStatus({
  promise,
  onUnavailable,
}: {
  promise: Promise<FeedReactionSummaryLoad>;
  onUnavailable: (error?: string) => void;
}) {
  const result = use(promise);
  useEffect(() => {
    if (!result.available || result.error) onUnavailable(result.error);
  }, [onUnavailable, result]);
  return null;
}

function FeedMediaHydrator({
  promise,
  onLoaded,
}: {
  promise: Promise<FeedMediaLoad>;
  onLoaded: (result: FeedMediaLoad) => void;
}) {
  const result = use(promise);
  useEffect(() => onLoaded(result), [onLoaded, result]);
  return null;
}

export function FeedLoadingFallback() {
  return (
    <div aria-busy="true">
      <p className="visually-hidden" role="status">Loading posts</p>
      <SkeletonPost />
      <SkeletonPost />
    </div>
  );
}

export interface FeedListProps {
  readonly initialPosts: FeedPost[];
  readonly initialOffset: number | null;
  readonly mode: FeedMode;
  readonly currentUserId: string;
  readonly authorId?: string;
  readonly includeOwnPendingPost?: boolean;
  readonly reactionSummaryPromise?: Promise<FeedReactionSummaryLoad>;
  readonly mediaPromise?: Promise<FeedMediaLoad>;
}

export function FeedList({
  initialPosts,
  initialOffset,
  mode,
  currentUserId,
  authorId,
  includeOwnPendingPost = false,
  reactionSummaryPromise,
  mediaPromise,
}: FeedListProps) {
  const [additionalPosts, setAdditionalPosts] = useState<FeedPost[]>([]);
  const [deletedPostIds, setDeletedPostIds] = useState<Set<string>>(new Set());
  const [nextOffset, setNextOffset] = useState(initialOffset);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reactionSummaryError, setReactionSummaryError] = useState("");
  const [reactionSummaryUnavailable, setReactionSummaryUnavailable] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [mediaError, setMediaError] = useState("");
  const [pendingPostPreviews, setPendingPostPreviews] = useState<PendingPostPreview[]>([]);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const pendingPreviewTimersRef = useRef(new Set<number>());
  const measurementRoute = mode === "profile"
    ? "profile"
    : mode === "for_you" ? "home" : mode;

  const posts = useMemo(() => {
    const seen = new Set<string>();
    return [...initialPosts, ...additionalPosts].filter((post) => {
      if (deletedPostIds.has(post.id) || seen.has(post.id)) return false;
      seen.add(post.id);
      return true;
    }).map((post) => {
      let changed = false;
      const media = post.media.map((item) => {
        const signedUrl = mediaUrls[item.storage_path];
        if (!signedUrl || signedUrl === item.signed_url) return item;
        changed = true;
        return { ...item, signed_url: signedUrl };
      });
      return changed ? { ...post, media } : post;
    });
  }, [additionalPosts, deletedPostIds, initialPosts, mediaUrls]);
  const firstPostWithMediaId = posts.find((post) => post.media.length > 0)?.id;
  const persistedPostIds = useMemo(() => new Set(initialPosts.map((post) => post.id)), [initialPosts]);
  const visiblePendingPostPreviews = pendingPostPreviews.filter(
    (item) => !item.persistedId || !persistedPostIds.has(item.persistedId),
  );
  const initialPostIds = useMemo(() => new Set(initialPosts.map((post) => post.id)), [initialPosts]);
  const handleReactionSummaryStatus = useCallback((summaryError?: string) => {
    if (summaryError) setReactionSummaryError(summaryError);
    else setReactionSummaryUnavailable(true);
  }, []);
  const handleMediaStatus = useCallback((result: FeedMediaLoad) => {
    recordRouteContentStage(
      measurementRoute,
      "primary-complete",
      "feed-media",
      result.error ? "failure" : "success",
    );
    if (result.error) {
      setMediaError(result.error);
      return;
    }
    setMediaUrls(result.urls);
    setMediaError("");
  }, [measurementRoute]);

  useEffect(() => {
    recordRouteContentStage(measurementRoute, "first-content", "feed");
    recordRouteContentStage(
      measurementRoute,
      "primary-complete",
      mode === "profile" ? "profile-posts" : "feed-rows",
    );
  }, [measurementRoute, mode, posts.length]);

  useEffect(() => {
    const showPreview = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const preview = event.detail as PendingPostPreview;
      const isVisibleFeed = mode === "for_you"
        || (mode === "campus" && includeOwnPendingPost)
        || (mode === "profile" && authorId === currentUserId && preview.authorId === currentUserId);
      if (!isVisibleFeed || preview.authorId !== currentUserId) return;
      setPendingPostPreviews((current) => [
        preview,
        ...current.filter((item) => item.temporaryId !== preview.temporaryId),
      ]);
    };
    const confirmPreview = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { temporaryId?: string; persistedId?: string };
      if (!detail.temporaryId || !detail.persistedId) return;
      setPendingPostPreviews((current) => current.map((item) => (
        item.temporaryId === detail.temporaryId
          ? { ...item, persistedId: detail.persistedId, status: "published" }
          : item
      )));
      const timer = window.setTimeout(() => {
        pendingPreviewTimersRef.current.delete(timer);
        setPendingPostPreviews((current) => current.filter((item) => item.temporaryId !== detail.temporaryId));
      }, 12_000);
      pendingPreviewTimersRef.current.add(timer);
    };
    const rejectPreview = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { temporaryId?: string };
      if (!detail.temporaryId) return;
      setPendingPostPreviews((current) => current.filter((item) => item.temporaryId !== detail.temporaryId));
    };
    window.addEventListener("campusly:post-pending", showPreview);
    window.addEventListener("campusly:post-confirmed", confirmPreview);
    window.addEventListener("campusly:post-failed", rejectPreview);
    return () => {
      window.removeEventListener("campusly:post-pending", showPreview);
      window.removeEventListener("campusly:post-confirmed", confirmPreview);
      window.removeEventListener("campusly:post-failed", rejectPreview);
    };
  }, [authorId, currentUserId, includeOwnPendingPost, mode]);

  useEffect(() => () => {
    for (const timer of pendingPreviewTimersRef.current) window.clearTimeout(timer);
    pendingPreviewTimersRef.current.clear();
  }, []);

  const loadNextPage = useCallback(async () => {
    if (loading || nextOffset === null) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadMoreFeed(mode, nextOffset, authorId);
      if ("error" in result) {
        setError(result.error ?? "Could not load more posts.");
      } else {
        setAdditionalPosts((current) => [...current, ...result.posts]);
        setNextOffset(result.nextOffset);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load more posts.");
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

  if (posts.length === 0 && visiblePendingPostPreviews.length === 0 && !loading && !error) {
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
      {reactionSummaryPromise && (
        <Suspense fallback={null}>
          <FeedReactionSummaryStatus promise={reactionSummaryPromise} onUnavailable={handleReactionSummaryStatus} />
        </Suspense>
      )}
      {mediaPromise && (
        <Suspense fallback={null}>
          <FeedMediaHydrator promise={mediaPromise} onLoaded={handleMediaStatus} />
        </Suspense>
      )}
      {(reactionSummaryUnavailable || posts.some((post) => !post.reaction_summary_available)) && (
        <p className="feed-migration-note" role="status">
          The latest reaction options and breakdowns will appear after the social database migration is applied.
        </p>
      )}
      {reactionSummaryError && (
        <p className="feed-migration-note" role="status">Reaction details could not be loaded. Open a reaction count to retry.</p>
      )}
      {mediaError && <p className="feed-migration-note" role="status">{mediaError}</p>}
      {visiblePendingPostPreviews.map((preview) => (
        <article className="feed-post feed-post-pending" key={preview.temporaryId} aria-busy={preview.status === "publishing"}>
          <header className="post-byline">
            <span className="post-author"><strong>You</strong><small>{preview.status === "publishing" ? "Publishing…" : "Published · syncing feed"}</small></span>
          </header>
          {preview.content && <p className="post-content">{preview.content}</p>}
          {preview.linkUrl && <p className="post-content">{preview.linkUrl}</p>}
          {preview.mediaUrls.length > 0 && (
            <div className={`post-media-grid${preview.mediaUrls.length === 1 ? " post-media-single" : ""}`}>
              {preview.mediaUrls.map((url, index) => (
                <Image key={url} src={url} alt={`Your selected post image ${index + 1}`} width={1000} height={750} unoptimized />
              ))}
            </div>
          )}
          {preview.pollOptions.length > 0 && (
            <div className="post-poll" aria-label="Poll draft">
              {preview.pollOptions.map((option, index) => <span className="poll-option-copy" key={`${index}-${option}`}>{option}</span>)}
            </div>
          )}
        </article>
      ))}
      {posts.map((post) => (
        <PostCard
          key={post.id}
          initialPost={post}
          currentUserId={currentUserId}
          onDeleted={removePost}
          prioritizeMedia={post.id === firstPostWithMediaId}
          reactionSummaryPromise={initialPostIds.has(post.id) ? reactionSummaryPromise : undefined}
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
        <button className="load-more-button" type="button" onClick={loadNextPage}>Load more posts</button>
      )}
      <div className="feed-sentinel" ref={sentinelRef} aria-hidden="true" />
      {posts.length > 0 && nextOffset === null && <p className="feed-endmark">YOU’RE CAUGHT UP FOR NOW.</p>}
    </div>
  );
}
