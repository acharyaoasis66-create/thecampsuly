"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Bookmark,
  Check,
  CircleHelp,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Share2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { Database } from "@/lib/supabase/database.types";
import type { FeedPost, PostReactionType } from "@/lib/social/data";
import { Avatar } from "./avatar";
import {
  createComment,
  deleteComment,
  deletePost,
  editComment,
  editPost,
  getPostComments,
  reportPost,
  toggleBookmark,
  toggleCommentReaction,
  toggleReaction,
  toggleRepost,
  voteInPoll,
} from "../social-actions";

type CommentRow = Omit<
  Database["public"]["Functions"]["get_post_comments"]["Returns"][number],
  "parent_id" | "author_avatar_url"
> & {
  parent_id: string | null;
  author_avatar_url: string | null;
  reaction_count: number;
  viewer_reacted: boolean;
  optimistic?: boolean;
};
const reactions: { type: PostReactionType; label: string; emoji: string }[] = [
  { type: "like", label: "Like", emoji: "👍" },
  { type: "love", label: "Love", emoji: "❤️" },
  { type: "haha", label: "Haha", emoji: "😂" },
  { type: "wow", label: "Wow", emoji: "😮" },
  { type: "sad", label: "Sad", emoji: "😢" },
  { type: "insightful", label: "Insightful", emoji: "💡" },
  { type: "celebrate", label: "Celebrate", emoji: "🎉" },
  { type: "support", label: "Support", emoji: "🤝" },
];
const existingReactionTypes = new Set<PostReactionType>(["like", "insightful", "celebrate", "support"]);

function getReactionType(value: string | null): PostReactionType | null {
  return reactions.find((item) => item.type === value)?.type ?? null;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function formatRelativeTime(value: string, now: number) {
  const elapsed = now - new Date(value).getTime();
  const seconds = Math.round(elapsed / 1000);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.35, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];
  let amount = seconds;
  for (const [limit, unit] of units) {
    if (Math.abs(amount) < limit) {
      return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-amount, unit);
    }
    amount = Math.round(amount / limit);
  }
  return "just now";
}

let relativeClockSnapshot = 0;
const relativeClockListeners = new Set<() => void>();
let relativeClockInterval: number | null = null;

function subscribeToRelativeClock(listener: () => void) {
  relativeClockListeners.add(listener);
  if (relativeClockInterval === null) {
    relativeClockSnapshot = Date.now();
    relativeClockInterval = window.setInterval(() => {
      relativeClockSnapshot = Date.now();
      relativeClockListeners.forEach((notify) => notify());
    }, 60_000);
    listener();
  }
  return () => {
    relativeClockListeners.delete(listener);
    if (relativeClockListeners.size === 0 && relativeClockInterval !== null) {
      window.clearInterval(relativeClockInterval);
      relativeClockInterval = null;
    }
  };
}

function getRelativeClockSnapshot() {
  return relativeClockSnapshot;
}

function getServerRelativeClockSnapshot() {
  return 0;
}

export interface CommentTimestampProps {
  readonly value: string;
}

function CommentTimestamp({ value }: CommentTimestampProps) {
  const now = useSyncExternalStore(
    subscribeToRelativeClock,
    getRelativeClockSnapshot,
    getServerRelativeClockSnapshot,
  );
  const label = now === 0 ? formatDate(value) : formatRelativeTime(value, now);
  return <time dateTime={value} title={formatDate(value)}>{label}</time>;
}

function postKindLabel(kind: string) {
  return {
    question: "QUESTION",
    achievement: "MILESTONE",
    project: "PROJECT NOTE",
    image: "PHOTO NOTE",
    link: "LINK NOTE",
    poll: "QUICK POLL",
    text: "",
  }[kind] ?? "STUDENT NOTE";
}

export interface PostCardProps {
  readonly initialPost: FeedPost;
  readonly currentUserId: string;
  readonly onDeleted?: (postId: string) => void;
  readonly prioritizeMedia?: boolean;
  readonly socialMigrationPending?: boolean;
}

export function PostCard({
  initialPost,
  currentUserId,
  onDeleted,
  prioritizeMedia = false,
  socialMigrationPending = false,
}: PostCardProps) {
  const [post, setPost] = useState(initialPost);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentReactionsAvailable, setCommentReactionsAvailable] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reactionSummaryOpen, setReactionSummaryOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentRow | null>(null);
  const [visibleCommentCount, setVisibleCommentCount] = useState(6);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentEditText, setCommentEditText] = useState("");
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("other");
  const [reportDetails, setReportDetails] = useState("");
  const [deleted, setDeleted] = useState(false);
  const reactionSummaryControlRef = useRef<HTMLDivElement>(null);
  const reactionSummaryButtonRef = useRef<HTMLButtonElement>(null);

  const isOwner = post.author_id === currentUserId;
  const primaryReaction = reactions.find((item) => item.type === post.my_reaction) ?? reactions[0];

  useEffect(() => {
    if (!reactionSummaryOpen) return;

    function dismissOnOutsidePointer(event: PointerEvent) {
      const control = reactionSummaryControlRef.current;
      if (control && event.target instanceof Node && !control.contains(event.target)) {
        setReactionSummaryOpen(false);
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setReactionSummaryOpen(false);
      reactionSummaryButtonRef.current?.focus();
    }

    document.addEventListener("pointerdown", dismissOnOutsidePointer);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOnOutsidePointer);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [reactionSummaryOpen]);

  function updateReactionSummary(
    current: FeedPost,
    previousReaction: string | null,
    nextReaction: PostReactionType | null,
  ) {
    const counts = new Map(current.reaction_summary.map((item) => [item.reaction_type, item.reaction_count]));
    const knownPreviousReaction = getReactionType(previousReaction);
    if (knownPreviousReaction) {
      const previousCount = counts.get(knownPreviousReaction) ?? 0;
      if (previousCount <= 1) counts.delete(knownPreviousReaction);
      else counts.set(knownPreviousReaction, previousCount - 1);
    }
    if (nextReaction) counts.set(nextReaction, (counts.get(nextReaction) ?? 0) + 1);
    return [...counts].map(([reaction_type, reaction_count]) => ({ reaction_type, reaction_count }));
  }

  async function react(reaction: PostReactionType) {
    if (busy) return;
    setFeedback("");
    setBusy("reaction");
    const previous = post;
    const nextReaction = post.my_reaction === reaction ? null : reaction;
    setPost((current) => {
      const summary = updateReactionSummary(current, current.my_reaction, nextReaction);
      return {
        ...current,
        my_reaction: nextReaction,
        reaction_count: Math.max(0, current.reaction_count
          + (current.my_reaction ? nextReaction ? 0 : -1 : 1)),
        reaction_summary: summary,
      };
    });
    try {
      const result = await toggleReaction(post.id, reaction);
      if (result.error) {
        setPost(previous);
        setFeedback(result.error);
      }
    } catch (actionError) {
      setPost(previous);
      setFeedback(actionError instanceof Error ? actionError.message : "Your reaction could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function toggleSaved() {
    if (busy) return;
    setFeedback("");
    setBusy("bookmark");
    const previous = post;
    setPost((current) => ({ ...current, is_bookmarked: !current.is_bookmarked }));
    try {
      const result = await toggleBookmark(post.id);
      if (result.error) {
        setPost(previous);
        setFeedback(result.error);
      }
    } catch (actionError) {
      setPost(previous);
      setFeedback(actionError instanceof Error ? actionError.message : "Your saved posts could not be updated.");
    } finally {
      setBusy("");
    }
  }

  async function toggleReposted() {
    if (busy) return;
    setFeedback("");
    setBusy("repost");
    const previous = post;
    setPost((current) => ({
      ...current,
      is_reposted: !current.is_reposted,
      repost_count: Math.max(0, current.repost_count + (current.is_reposted ? -1 : 1)),
    }));
    try {
      const result = await toggleRepost(post.id);
      if (result.error) {
        setPost(previous);
        setFeedback(result.error);
      }
    } catch (actionError) {
      setPost(previous);
      setFeedback(actionError instanceof Error ? actionError.message : "Your repost could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function openComments() {
    const shouldOpen = !commentsOpen;
    setCommentsOpen(shouldOpen);
    if (!shouldOpen || comments.length > 0) return;
    setCommentsLoading(true);
    setCommentsError("");
    try {
      const result = await getPostComments(post.id);
      if (result.error) setCommentsError(result.error);
      else {
        setComments(result.comments);
        setCommentReactionsAvailable(result.reactionFeaturesAvailable ?? false);
      }
    } catch (actionError) {
      setCommentsError(actionError instanceof Error ? actionError.message : "Comments could not be loaded.");
    } finally {
      setCommentsLoading(false);
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !commentText.trim()) return;
    const content = commentText.trim();
    const optimisticId = `pending-${crypto.randomUUID()}`;
    const optimisticComment: CommentRow = {
      id: optimisticId,
      post_id: post.id,
      author_id: currentUserId,
      parent_id: replyTo?.id ?? null,
      content,
      created_at: new Date().toISOString(),
      author_username: "you",
      author_full_name: "You",
      author_avatar_url: null,
      reaction_count: 0,
      viewer_reacted: false,
      optimistic: true,
    };
    setComments((current) => [...current, optimisticComment]);
    setVisibleCommentCount((current) => Math.max(current, comments.length + 1));
    setPost((current) => ({ ...current, comment_count: current.comment_count + 1 }));
    setCommentText("");
    setReplyTo(null);
    setBusy("comment");
    setCommentsError("");
    let commentSaved = false;
    try {
      const result = await createComment(post.id, content, optimisticComment.parent_id ?? undefined);
      if (result.error) {
        setComments((current) => current.filter((comment) => comment.id !== optimisticId));
        setPost((current) => ({ ...current, comment_count: Math.max(0, current.comment_count - 1) }));
        setCommentsError(result.error);
      } else {
        commentSaved = true;
        const savedId = result.value;
        if (savedId) {
          setComments((current) => current.map((comment) => (
            comment.id === optimisticId ? { ...comment, id: savedId, optimistic: false } : comment
          )));
        }
        try {
          const refreshed = await getPostComments(post.id);
          if (refreshed.error) {
            setCommentsError(refreshed.error);
          } else {
            setComments(refreshed.comments);
            setCommentReactionsAvailable(refreshed.reactionFeaturesAvailable ?? false);
          }
        } catch (refreshError) {
          setCommentsError(refreshError instanceof Error
            ? refreshError.message
            : "Your comment was posted, but the conversation could not be refreshed.");
        }
      }
    } catch (actionError) {
      if (!commentSaved) {
        setComments((current) => current.filter((comment) => comment.id !== optimisticId));
        setPost((current) => ({ ...current, comment_count: Math.max(0, current.comment_count - 1) }));
      }
      setCommentsError(actionError instanceof Error ? actionError.message : "Your comment could not be posted.");
    } finally {
      setBusy("");
    }
  }

  async function saveCommentEdit(event: FormEvent<HTMLFormElement>, commentId: string) {
    event.preventDefault();
    if (busy || !commentEditText.trim()) return;
    const previousComments = comments;
    const nextContent = commentEditText.trim();
    setComments((current) => current.map((comment) => (
      comment.id === commentId ? { ...comment, content: nextContent } : comment
    )));
    setEditingCommentId(null);
    setBusy("comment-edit");
    try {
      const result = await editComment(commentId, nextContent);
      if (result.error) {
        setComments(previousComments);
        setCommentsError(result.error);
      }
    } catch (actionError) {
      setComments(previousComments);
      setCommentsError(actionError instanceof Error ? actionError.message : "Your comment could not be edited.");
    } finally {
      setBusy("");
    }
  }

  async function removeComment(commentId: string) {
    if (busy || !window.confirm("Delete this comment and its replies?")) return;
    const previousComments = comments;
    const removedIds = new Set([commentId]);
    let hasMore = true;
    while (hasMore) {
      hasMore = false;
      for (const comment of previousComments) {
        if (comment.parent_id && removedIds.has(comment.parent_id) && !removedIds.has(comment.id)) {
          removedIds.add(comment.id);
          hasMore = true;
        }
      }
    }
    const removedCount = previousComments.filter((comment) => removedIds.has(comment.id)).length;
    setComments((current) => current.filter((comment) => !removedIds.has(comment.id)));
    setPost((current) => ({ ...current, comment_count: Math.max(0, current.comment_count - removedCount) }));
    setBusy("comment-delete");
    try {
      const result = await deleteComment(commentId);
      if (result.error) {
        setComments(previousComments);
        setPost((current) => ({ ...current, comment_count: current.comment_count + removedCount }));
        setCommentsError(result.error);
      }
    } catch (actionError) {
      setComments(previousComments);
      setPost((current) => ({ ...current, comment_count: current.comment_count + removedCount }));
      setCommentsError(actionError instanceof Error ? actionError.message : "Your comment could not be deleted.");
    } finally {
      setBusy("");
    }
  }

  async function toggleCommentLike(commentId: string) {
    if (busy) return;
    const previousComments = comments;
    setComments((current) => current.map((comment) => (
      comment.id === commentId
        ? {
          ...comment,
          viewer_reacted: !comment.viewer_reacted,
          reaction_count: Math.max(0, comment.reaction_count + (comment.viewer_reacted ? -1 : 1)),
        }
        : comment
    )));
    setBusy(`comment-like-${commentId}`);
    try {
      const result = await toggleCommentReaction(commentId);
      if (result.error) {
        setComments(previousComments);
        setCommentsError(result.error);
      }
    } catch (actionError) {
      setComments(previousComments);
      setCommentsError(actionError instanceof Error ? actionError.message : "Your reaction could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("edit");
    setFeedback("");
    try {
      const result = await editPost(post.id, editText);
      if (result.error) setFeedback(result.error);
      else {
        setPost((current) => ({ ...current, content: editText.trim() }));
        setEditOpen(false);
      }
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : "The post could not be updated.");
    } finally {
      setBusy("");
    }
  }

  async function removePost() {
    if (busy || !window.confirm("Delete this post? This cannot be undone.")) return;
    setBusy("delete");
    setFeedback("");
    try {
      const result = await deletePost(post.id);
      if (result.success) {
        setDeleted(true);
        if (!result.error) onDeleted?.(post.id);
      }
      if (result.error) setFeedback(result.error);
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : "The post could not be deleted.");
    } finally {
      setBusy("");
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("report");
    try {
      const result = await reportPost(post.id, reportReason, reportDetails);
      if (result.error) setFeedback(result.error);
      else {
        setReportOpen(false);
        setFeedback("Thanks for letting us know. Your report is private.");
      }
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : "Your report could not be sent.");
    } finally {
      setBusy("");
    }
  }

  async function sharePost() {
    const url = `${window.location.origin}/post/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: "A post on Campusly", url });
      else {
        await navigator.clipboard.writeText(url);
        setFeedback("Post link copied.");
      }
    } catch (shareError) {
      if (shareError instanceof Error && shareError.name === "AbortError") return;
      setFeedback(shareError instanceof Error ? `Could not share this post: ${shareError.message}` : "Could not share this post.");
    }
  }

  async function submitVote(optionId: string) {
    if (busy || post.poll?.options.some((option) => option.voted)) return;
    setBusy("vote");
    setFeedback("");
    try {
      const result = await voteInPoll(post.id, optionId);
      if (result.error) setFeedback(result.error);
      else {
        setPost((current) => ({
          ...current,
          poll: current.poll ? {
            ...current.poll,
            options: current.poll.options.map((option) => ({
              ...option,
              voted: option.id === optionId,
              vote_count: option.vote_count
                + (option.id === optionId ? 1 : 0)
                - (option.voted && option.id !== optionId ? 1 : 0),
            })),
          } : null,
        }));
      }
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : "Your vote could not be recorded.");
    } finally {
      setBusy("");
    }
  }

  const linkHost = post.link_url ? (() => {
    try { return new URL(post.link_url).hostname; } catch { return post.link_url; }
  })() : null;
  const topReactions = [...post.reaction_summary]
    .sort((left, right) => right.reaction_count - left.reaction_count);
  const availableReactions = post.reaction_summary_available
    ? reactions
    : reactions.filter((reaction) => existingReactionTypes.has(reaction.type));

  if (deleted) {
    return feedback ? <p className="post-feedback post-delete-feedback" role="status">{feedback}</p> : null;
  }

  return (
    <article className="feed-post" data-post-type={post.post_type} aria-labelledby={`post-${post.id}-author`}>
      <header className="post-byline">
        <Link className="post-author" href={`/profile/${post.author_username}`}>
          <Avatar name={post.author_full_name} src={post.author_avatar_url} />
          <span>
            <strong id={`post-${post.id}-author`}>{post.author_full_name}</strong>
            <small>@{post.author_username}{post.author_institution_name ? ` · ${post.author_institution_name}` : ""}</small>
          </span>
        </Link>
        <div className="post-byline-meta">
          {postKindLabel(post.post_type) && <span className="post-kind">{postKindLabel(post.post_type)}</span>}
          <Link className="post-date" href={`/post/${post.id}`} aria-label={`Open post from ${formatDate(post.created_at)}`}>
            {formatDate(post.created_at)}
          </Link>
          <details className="post-menu">
            <summary aria-label="Post options"><MoreHorizontal size={18} /></summary>
            <div className="post-menu-panel">
              <button type="button" onClick={sharePost}><Share2 size={14} /> Share</button>
              {isOwner ? (
                <>
                  <button type="button" onClick={() => { setEditText(post.content); setEditOpen(!editOpen); }}>
                    <Check size={14} /> Edit note
                  </button>
                  <button type="button" className="destructive-action" onClick={removePost} disabled={busy !== ""}>
                    <Trash2 size={14} /> Delete post
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setReportOpen(!reportOpen)}>
                  <ShieldAlert size={14} /> Report
                </button>
              )}
            </div>
          </details>
        </div>
      </header>

      {post.content && (
        <p className="post-content">{post.content}</p>
      )}

      {linkHost && post.link_url && (
        <a className="post-link-preview" href={post.link_url} target="_blank" rel="noreferrer noopener">
          <span className="eyebrow">LINK SHARED</span>
          <strong>{linkHost}</strong>
          <span>{post.link_url}</span>
        </a>
      )}

      {post.media.length > 0 && (
        <div className={`post-media-grid${post.media.length === 1 ? " post-media-single" : ""}`}>
          {post.media.map((media, index) => (
            <Image
              key={media.id}
              src={media.signed_url}
              alt={media.alt_text ?? `Image shared by ${post.author_full_name}`}
              width={1000}
              height={750}
              unoptimized
              loading={prioritizeMedia && index === 0 ? "eager" : "lazy"}
              fetchPriority={prioritizeMedia && index === 0 ? "high" : "auto"}
            />
          ))}
        </div>
      )}

      {post.poll && (
        <section className="post-poll" aria-label="Poll choices">
          {post.poll.options.map((option) => {
            const total = post.poll?.options.reduce((sum, item) => sum + item.vote_count, 0) ?? 0;
            const percent = total ? Math.round((option.vote_count / total) * 100) : 0;
            const hasVoted = post.poll?.options.some((item) => item.voted) ?? false;
            return (
              <button
                className={`poll-option${option.voted ? " poll-option-voted" : ""}`}
                key={option.id}
                type="button"
                disabled={hasVoted || busy === "vote"}
                onClick={() => submitVote(option.id)}
              >
                <span className="poll-option-progress" style={{ width: `${hasVoted ? percent : 0}%` }} />
                <span className="poll-option-copy">{option.option_text}</span>
                {hasVoted && <span className="poll-option-percent">{percent}% · {option.vote_count}</span>}
              </button>
            );
          })}
          <small>{post.poll.options.reduce((sum, option) => sum + option.vote_count, 0)} votes</small>
        </section>
      )}

      {(editOpen || reportOpen) && (
        <div className="post-inline-panel">
          {editOpen && (
            <form onSubmit={submitEdit}>
              <label htmlFor={`edit-${post.id}`}>Edit your post</label>
              <textarea id={`edit-${post.id}`} value={editText} onChange={(event) => setEditText(event.target.value)} maxLength={3000} rows={4} />
              <div className="inline-panel-actions">
                <button className="text-button" type="button" onClick={() => setEditOpen(false)}>Cancel</button>
                <button className="button button-signal" type="submit" disabled={busy === "edit"}>{busy === "edit" ? "Saving…" : "Save edit"}</button>
              </div>
            </form>
          )}
          {reportOpen && (
            <form onSubmit={submitReport}>
              <label htmlFor={`report-${post.id}`}>What is the concern?</label>
              <select id={`report-${post.id}`} value={reportReason} onChange={(event) => setReportReason(event.target.value)}>
                <option value="spam">Spam</option>
                <option value="harassment">Harassment</option>
                <option value="unsafe">Unsafe content</option>
                <option value="misinformation">Misinformation</option>
                <option value="copyright">Copyright</option>
                <option value="other">Something else</option>
              </select>
              <textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={1000} rows={3} placeholder="Add context (optional)" aria-label="Report details" />
              <div className="inline-panel-actions">
                <button className="text-button" type="button" onClick={() => setReportOpen(false)}>Cancel</button>
                <button className="button button-signal" type="submit" disabled={busy === "report"}>{busy === "report" ? "Sending…" : "Send private report"}</button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="post-counts" aria-label="Post activity">
        <div className="post-reaction-summary-control" ref={reactionSummaryControlRef}>
          <button
            className="post-reaction-summary"
            type="button"
            ref={reactionSummaryButtonRef}
            onClick={() => setReactionSummaryOpen((open) => !open)}
            aria-expanded={reactionSummaryOpen}
            aria-label={`${post.reaction_count} reactions. ${reactionSummaryOpen ? "Hide" : "Show"} reaction breakdown`}
          >
            {topReactions.map((reaction) => (
              <span className="post-reaction-summary-item" key={reaction.reaction_type}>
                <span aria-hidden="true">{reactions.find((item) => item.type === reaction.reaction_type)?.emoji}</span>
                <span className="visually-hidden">{reaction.reaction_type}</span>
              </span>
            ))}
            <span>{post.reaction_count} {post.reaction_count === 1 ? "reaction" : "reactions"}</span>
          </button>
          {reactionSummaryOpen && (
            <div className="post-reaction-breakdown" id={`reaction-breakdown-${post.id}`} role="group" aria-label="Reaction breakdown">
              {post.reaction_summary.length > 0
                ? post.reaction_summary.map((reaction) => {
                  const option = reactions.find((item) => item.type === reaction.reaction_type);
                  return (
                    <div className="post-reaction-breakdown-row" key={reaction.reaction_type}>
                      <span aria-hidden="true">{option?.emoji ?? "•"}</span>
                      <span>{option?.label ?? reaction.reaction_type}</span>
                      <strong>{reaction.reaction_count}</strong>
                    </div>
                  );
                })
                : <p>{post.reaction_summary_available ? "No reactions yet." : "Reaction details are unavailable."}</p>}
            </div>
          )}
        </div>
        <button
          className="post-count-link"
          type="button"
          onClick={openComments}
          aria-expanded={commentsOpen}
          aria-label={`${post.comment_count} comments. ${commentsOpen ? "Hide" : "View"} comments`}
        >
          {post.comment_count} {post.comment_count === 1 ? "comment" : "comments"}
        </button>
        <span>{post.repost_count} reposts</span>
      </div>
      <div className="post-actions">
        <div className="post-reaction-control">
          <button
            className={`post-action${post.my_reaction ? " post-action-active" : ""}`}
            type="button"
            disabled={busy === "reaction"}
            onClick={() => react(getReactionType(post.my_reaction) ?? "like")}
            aria-label={post.my_reaction ? `Remove ${primaryReaction.label.toLowerCase()} reaction` : "Like post"}
            aria-pressed={Boolean(post.my_reaction)}
          >
            {post.my_reaction
              ? <span className="post-reaction-emoji" aria-hidden="true">{primaryReaction.emoji}</span>
              : <Heart size={16} />}
            {post.my_reaction === "like" ? "Liked" : post.my_reaction ? primaryReaction.label : "Like"}
          </button>
          <details className="reaction-picker">
            <summary aria-label="Choose a reaction">+</summary>
            <div className="reaction-picker-panel">
              {availableReactions.map(({ type, label, emoji }) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => react(type)}
                  aria-label={label}
                  aria-pressed={post.my_reaction === type}
                  title={label}
                >
                  <span aria-hidden="true">{emoji}</span>
                </button>
              ))}
            </div>
          </details>
        </div>
        <button
          className="post-action"
          type="button"
          onClick={openComments}
          aria-expanded={commentsOpen}
          aria-label={commentsOpen ? "Hide comments" : "View comments"}
        >
          <MessageCircle size={16} /> {commentsOpen ? "Hide comments" : "Comment"}
        </button>
        <button className={`post-action${post.is_reposted ? " post-action-active" : ""}`} type="button" onClick={toggleReposted} disabled={busy === "repost"}>
          <Repeat2 size={16} /> {post.is_reposted ? "Reposted" : "Repost"}
        </button>
        <button className={`post-action post-save${post.is_bookmarked ? " post-action-active" : ""}`} type="button" onClick={toggleSaved} disabled={busy === "bookmark"} aria-label={post.is_bookmarked ? "Remove saved post" : "Save post"}>
          <Bookmark size={16} />
        </button>
      </div>

      {feedback && <p className="post-feedback" role="status">{feedback}</p>}
      {socialMigrationPending && !post.reaction_summary_available && (
        <p className="post-feedback" role="status">
          New reaction options and comment likes are waiting for the social database migration.
        </p>
      )}

      {commentsOpen && (
        <section className="comments-panel" aria-label="Comments">
          {commentsLoading && <p className="inline-status">Opening the conversation…</p>}
          {commentsError && <p className="form-message form-error" role="alert">{commentsError}</p>}
          {!commentReactionsAvailable && (
            <p className="inline-status">Comment likes will be available after the social database migration.</p>
          )}
          {!commentsLoading && comments.length === 0 && !commentsError && (
            <p className="comments-empty"><CircleHelp size={15} /> Be the first to add a thought.</p>
          )}
          <div className="comment-list">
            {comments.slice(0, visibleCommentCount).map((comment) => (
              <article className={`comment-entry${comment.parent_id ? " comment-reply" : ""}`} key={comment.id}>
                <Avatar name={comment.author_full_name} src={comment.author_avatar_url || null} size="small" />
                <div className="comment-copy">
                  <p className="comment-byline">
                    <Link href={`/profile/${comment.author_username}`}><strong>{comment.author_full_name}</strong></Link>
                    <span>@{comment.author_username}</span>
                    <CommentTimestamp value={comment.created_at} />
                    {comment.optimistic && <span className="comment-pending">Posting…</span>}
                  </p>
                  {editingCommentId === comment.id ? (
                    <form className="comment-edit-form" onSubmit={(event) => saveCommentEdit(event, comment.id)}>
                      <label className="visually-hidden" htmlFor={`edit-comment-${comment.id}`}>Edit your comment</label>
                      <textarea
                        id={`edit-comment-${comment.id}`}
                        value={commentEditText}
                        onChange={(event) => setCommentEditText(event.target.value)}
                        maxLength={1200}
                        rows={3}
                      />
                      <div>
                        <button className="text-button" type="button" onClick={() => setEditingCommentId(null)}>Cancel</button>
                        <button className="text-button" type="submit" disabled={busy !== "" || !commentEditText.trim()}>Save</button>
                      </div>
                    </form>
                  ) : (
                    <div>{comment.content}</div>
                  )}
                  <div className="comment-actions">
                    <button
                      className={`text-button comment-like-button${comment.viewer_reacted ? " comment-like-active" : ""}`}
                      type="button"
                      onClick={() => toggleCommentLike(comment.id)}
                      disabled={busy !== "" || comment.optimistic || !commentReactionsAvailable}
                      aria-pressed={comment.viewer_reacted}
                      aria-label={comment.viewer_reacted ? "Unlike comment" : "Like comment"}
                    >
                      <Heart size={13} fill={comment.viewer_reacted ? "currentColor" : "none"} />
                      {comment.reaction_count > 0 && <span>{comment.reaction_count}</span>}
                    </button>
                    {!comment.parent_id && (
                      <button
                        className="text-button comment-reply-button"
                        type="button"
                        disabled={comment.optimistic}
                        onClick={() => setReplyTo(comment)}
                      >
                        Reply
                      </button>
                    )}
                    {comment.author_id === currentUserId && !comment.optimistic && (
                      <>
                        <button
                          className="text-button comment-reply-button"
                          type="button"
                          disabled={busy !== ""}
                          onClick={() => {
                            setCommentEditText(comment.content);
                            setEditingCommentId(comment.id);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          className="text-button comment-reply-button comment-delete-button"
                          type="button"
                          disabled={busy !== ""}
                          onClick={() => void removeComment(comment.id)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
          {(comments.length > visibleCommentCount || visibleCommentCount > 6) && (
            <div className="comment-expansion">
              {comments.length > visibleCommentCount && (
                <button
                  className="text-button comment-expand-button"
                  type="button"
                  onClick={() => setVisibleCommentCount((count) => Math.min(comments.length, count + 10))}
                >
                  Show {Math.min(10, comments.length - visibleCommentCount)} more comments
                </button>
              )}
              {visibleCommentCount > 6 && (
                <button
                  className="text-button comment-expand-button"
                  type="button"
                  onClick={() => setVisibleCommentCount(6)}
                >
                  Show fewer
                </button>
              )}
            </div>
          )}
          <form className="comment-form" onSubmit={submitComment}>
            {replyTo && (
              <div className="replying-to">Replying to @{replyTo.author_username}
                <button type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>×</button>
              </div>
            )}
            <label className="visually-hidden" htmlFor={`comment-${post.id}`}>Add a comment</label>
            <textarea id={`comment-${post.id}`} value={commentText} onChange={(event) => setCommentText(event.target.value)} maxLength={1200} rows={2} placeholder="Add to the conversation…" />
            <button className="button button-dark" type="submit" disabled={busy === "comment" || !commentText.trim()}>{busy === "comment" ? "Posting…" : replyTo ? "Reply" : "Comment"}</button>
          </form>
        </section>
      )}
    </article>
  );
}
