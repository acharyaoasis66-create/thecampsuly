"use server";

import { z } from "zod";
import { getFeedPage, isPostReactionType, type FeedMode, type FeedReactionSummary } from "@/lib/social/data";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { measureServerOperation } from "@/lib/performance/server";

export type SocialActionResult = {
  error?: string;
  success?: boolean;
  value?: string | null;
};

type SocialBooleanActionResult = {
  error?: string;
  success?: boolean;
  value?: boolean;
};

export async function loadMoreFeed(
  mode: FeedMode,
  offset: number,
  authorId?: string,
) {
  if (!["for_you", "following", "campus", "profile"].includes(mode) || !Number.isSafeInteger(offset) || offset < 0) {
    return { error: "That feed page is not available.", posts: [], nextOffset: null };
  }
  const session = await getAuthenticatedClient();
  if ("error" in session) return { error: session.error, posts: [], nextOffset: null };
  try {
    return await getFeedPage(mode, offset, authorId, undefined, "feed.pagination", false);
  } catch (loadError) {
    return {
      error: loadError instanceof Error ? loadError.message : "Could not load more posts.",
      posts: [],
      nextOffset: null,
    };
  }
}

const postDraftSchema = z.object({
  postType: z.enum(["text", "image", "link", "poll", "question", "achievement", "project"]),
  content: z.string().trim().max(3000, "Keep posts under 3,000 characters."),
  audience: z.enum(["public", "followers"]),
  linkUrl: z.string().url().max(2048).refine((value) => /^https?:\/\//i.test(value)).optional(),
  mediaPaths: z.array(z.string().max(180)).max(5),
  pollOptions: z.array(z.string().trim().min(1).max(100)).max(6),
});

const socialIdSchema = z.string().uuid();
const reactionSchema = z.enum([
  "like",
  "love",
  "haha",
  "wow",
  "sad",
  "insightful",
  "celebrate",
  "support",
]);

function extractMentions(content: string): string[] {
  const mentions = new Set<string>();
  const expression = /(?:^|[^\w])@([A-Za-z0-9_]{3,24})/g;
  let match: RegExpExecArray | null;
  while ((match = expression.exec(content)) !== null) mentions.add(match[1].toLowerCase());
  return [...mentions].slice(0, 30);
}

function extractTopics(content: string): string[] {
  const topics = new Set<string>();
  const expression = /#([A-Za-z0-9_]{1,40})/g;
  let match: RegExpExecArray | null;
  while ((match = expression.exec(content)) !== null) topics.add(match[1].toLowerCase());
  return [...topics].slice(0, 20);
}

async function getAuthenticatedClient() {
  if (!isSupabaseConfigured()) return { error: "Social features need a configured Supabase project." } as const;
  const supabase = await createClient();
  const { data: { user }, error } = await measureServerOperation(
    "social-action",
    "auth.verify_user",
    "sequential",
    () => supabase.auth.getUser(),
    (result) => Boolean(result.error),
  );
  if (error && error.name !== "AuthSessionMissingError") {
    return { error: `Could not verify your session: ${error.message}` } as const;
  }
  if (!user) return { error: "Your session has expired. Sign in again to continue." } as const;
  return { supabase, user } as const;
}

export async function createPost(input: unknown): Promise<SocialActionResult> {
  const parsed = postDraftSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase, user, error: authError } = await getAuthenticatedClient();
  if (authError) return { error: authError };

  const { data: profile, error: profileError } = await measureServerOperation(
    "social-action",
    "post.profile_visibility",
    "sequential",
    () => supabase
      .from("profiles")
      .select("is_public")
      .eq("id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (profileError) return { error: `Could not confirm your profile: ${profileError.message}` };
  if (!profile) return { error: "Complete your profile before publishing." };
  if (!profile.is_public && parsed.data.audience === "public") {
    return { error: "Your profile is private. Choose followers-only visibility for this post." };
  }
  if (parsed.data.mediaPaths.some((path) => path.split("/")[0] !== user.id)) {
    return { error: "One of the selected images does not belong to your account." };
  }
  if (parsed.data.postType === "image" && parsed.data.mediaPaths.length === 0) {
    return { error: "Choose at least one image for an image post." };
  }
  if (parsed.data.postType === "poll" && parsed.data.pollOptions.length < 2) {
    return { error: "Add at least two choices to your poll." };
  }
  if (parsed.data.postType !== "poll" && parsed.data.pollOptions.length > 0) {
    return { error: "Poll choices can only be added to a poll." };
  }
  if (
    parsed.data.postType === "link" &&
    !parsed.data.linkUrl
  ) {
    return { error: "Add a valid http or https link." };
  }
  if (
    !parsed.data.content &&
    parsed.data.mediaPaths.length === 0 &&
    parsed.data.postType !== "poll"
  ) {
    return { error: "Add some words or an image before publishing." };
  }

  const { data, error } = await measureServerOperation(
    "social-action",
    "post.create",
    "sequential",
    () => supabase.rpc("create_social_post", {
      p_post_type: parsed.data.postType,
      p_content: parsed.data.content,
      p_audience: parsed.data.audience,
      ...(parsed.data.linkUrl ? { p_link_url: parsed.data.linkUrl } : {}),
      p_media_paths: parsed.data.mediaPaths,
      p_poll_options: parsed.data.pollOptions,
      p_mentions: extractMentions(parsed.data.content),
      p_topics: extractTopics(parsed.data.content),
    }),
    (result) => Boolean(result.error),
  );
  if (error) return { error: `Could not publish your post: ${error.message}` };
  return { success: true, value: data };
}

export async function getPostComments(postId: string) {
  if (!socialIdSchema.safeParse(postId).success) {
    return { error: "That post could not be found.", comments: [] };
  }
  const { supabase, error } = await getAuthenticatedClient();
  if (error) return { error, comments: [] };
  const [commentsResult, reactionsResult] = await Promise.all([
    measureServerOperation(
      "social-action",
      "comments.list",
      "parallel",
      () => supabase.rpc("get_post_comments", { p_post_id: postId }),
      (result) => Boolean(result.error),
    ),
    measureServerOperation(
      "social-action",
      "comments.reaction_summary",
      "parallel",
      () => supabase.rpc("get_post_comment_reaction_summary", { p_post_id: postId }),
      (result) => Boolean(result.error),
    ),
  ]);
  if (commentsResult.error) {
    return { error: `Could not load comments: ${commentsResult.error.message}`, comments: [] };
  }
  const commentReactionSummaryUnavailable = reactionsResult.error?.code === "PGRST202";
  if (reactionsResult.error && !commentReactionSummaryUnavailable) {
    return { error: `Could not load comment reactions: ${reactionsResult.error.message}`, comments: [] };
  }
  const summaryByComment = new Map((reactionsResult.data ?? []).map((summary) => [summary.comment_id, summary]));
  return {
    comments: (commentsResult.data ?? []).map((comment) => {
      const summary = summaryByComment.get(comment.id);
      return {
        ...comment,
        reaction_count: summary?.reaction_count ?? 0,
        viewer_reacted: summary?.viewer_reacted ?? false,
      };
    }),
    reactionFeaturesAvailable: !commentReactionSummaryUnavailable,
  };
}

export async function getPostReactionSummary(postId: string): Promise<{
  error?: string;
  available: boolean;
  summary: FeedReactionSummary[];
}> {
  if (!socialIdSchema.safeParse(postId).success) {
    return { error: "That post could not be found.", available: false, summary: [] };
  }
  const { supabase, error: authError } = await getAuthenticatedClient();
  if (authError) return { error: authError, available: false, summary: [] };

  const { data, error } = await measureServerOperation(
    "feed",
    "reaction_summary_on_demand",
    "sequential",
    () => supabase.rpc("get_post_reaction_summary", { p_post_ids: [postId] }),
    (result) => Boolean(result.error),
  );
  if (error?.code === "PGRST202") return { available: false, summary: [] };
  if (error) {
    return {
      error: `Could not load reaction details: ${error.message}`,
      available: false,
      summary: [],
    };
  }

  return {
    available: true,
    summary: data.flatMap((item) => isPostReactionType(item.reaction_type)
      ? [{ reaction_type: item.reaction_type, reaction_count: item.reaction_count }]
      : []),
  };
}

export async function editPost(postId: string, content: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const parsedContent = z.string().trim().min(1).max(3000).safeParse(content);
  if (!parsedContent.success) return { error: "Posts must contain between 1 and 3,000 characters." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const result = await supabase
    .from("posts")
    .update({ content: parsedContent.data })
    .eq("id", postId)
    .eq("author_id", user.id)
    .select("id")
    .maybeSingle();
  if (result.error) return { error: `Could not update your post: ${result.error.message}` };
  if (!result.data) return { error: "That post is no longer available to edit." };
  return { success: true };
}

export async function deletePost(postId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const { supabase, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data: paths, error: deleteError } = await supabase.rpc("remove_social_post", {
    p_post_id: postId,
  });
  if (deleteError) return { error: `Could not delete the post: ${deleteError.message}` };
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from("thebook-post-media")
      .remove(paths);
    if (storageError) {
      return {
        success: true,
        error: `The post was deleted, but its images could not be removed: ${storageError.message}`,
      };
    }
  }
  return { success: true };
}

export async function toggleReaction(
  postId: string,
  reaction: string,
): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success || !reactionSchema.safeParse(reaction).success) {
    return { error: "Choose a valid reaction." };
  }
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "reaction.read_state",
    "sequential",
    () => supabase
      .from("post_reactions")
      .select("reaction_type")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not read your reaction: ${readError.message}` };

  if (current?.reaction_type === reaction) {
    const { error: deleteError } = await measureServerOperation(
      "social-action",
      "reaction.delete",
      "sequential",
      () => supabase
        .from("post_reactions")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", user.id),
      (result) => Boolean(result.error),
    );
    if (deleteError) return { error: `Could not remove your reaction: ${deleteError.message}` };
    return { success: true, value: null };
  }

  const result = await measureServerOperation(
    "social-action",
    current ? "reaction.update" : "reaction.insert",
    "sequential",
    () => current
      ? supabase
        .from("post_reactions")
        .update({ reaction_type: reaction })
        .eq("post_id", postId)
        .eq("user_id", user.id)
      : supabase
        .from("post_reactions")
        .insert({ post_id: postId, user_id: user.id, reaction_type: reaction }),
    (response) => Boolean(response.error),
  );
  const { error: saveError } = result;
  if (saveError) return { error: `Could not save your reaction: ${saveError.message}` };
  return { success: true, value: reaction };
}

export async function setPostReaction(
  postId: string,
  reaction: string | null,
): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success || (reaction !== null && !reactionSchema.safeParse(reaction).success)) {
    return { error: "Choose a valid reaction." };
  }
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  if (reaction === null) {
    const { error: saveError } = await measureServerOperation(
      "social-action",
      "reaction.set_none",
      "sequential",
      () => supabase.from("post_reactions").delete()
        .eq("post_id", postId)
        .eq("user_id", user.id),
      (response) => Boolean(response.error),
    );
    if (saveError) return { error: `Could not save your reaction: ${saveError.message}` };
    return { success: true, value: null };
  }

  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "reaction.read_state",
    "sequential",
    () => supabase
      .from("post_reactions")
      .select("reaction_type")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not read your reaction: ${readError.message}` };

  const { error: saveError } = await measureServerOperation(
    "social-action",
    current ? "reaction.update" : "reaction.insert",
    "sequential",
    () => current
      ? supabase
        .from("post_reactions")
        .update({ reaction_type: reaction })
        .eq("post_id", postId)
        .eq("user_id", user.id)
      : supabase
        .from("post_reactions")
        .insert({ post_id: postId, user_id: user.id, reaction_type: reaction }),
    (result) => Boolean(result.error),
  );
  if (saveError) return { error: `Could not save your reaction: ${saveError.message}` };
  return { success: true, value: reaction };
}

export async function toggleBookmark(postId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "bookmark.read_state",
    "sequential",
    () => supabase
      .from("bookmarks")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not read your saved posts: ${readError.message}` };
  const result = await measureServerOperation(
    "social-action",
    current ? "bookmark.delete" : "bookmark.insert",
    "sequential",
    () => current
      ? supabase.from("bookmarks").delete().eq("post_id", postId).eq("user_id", user.id)
      : supabase.from("bookmarks").insert({ post_id: postId, user_id: user.id }),
    (response) => Boolean(response.error),
  );
  if (result.error) return { error: `Could not update your saved posts: ${result.error.message}` };
  return { success: true, value: current ? null : "saved" };
}

export async function setPostBookmarked(postId: string, bookmarked: boolean): Promise<SocialBooleanActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const result = bookmarked
    ? await measureServerOperation(
      "social-action",
      "bookmark.set_saved",
      "sequential",
      () => supabase.from("bookmarks").upsert(
        { post_id: postId, user_id: user.id },
        { onConflict: "post_id,user_id", ignoreDuplicates: true },
      ),
      (response) => Boolean(response.error),
    )
    : await measureServerOperation(
      "social-action",
      "bookmark.set_removed",
      "sequential",
      () => supabase.from("bookmarks").delete()
        .eq("post_id", postId)
        .eq("user_id", user.id),
      (response) => Boolean(response.error),
    );
  if (result.error) return { error: `Could not update your saved posts: ${result.error.message}` };
  return { success: true, value: bookmarked };
}

export async function toggleRepost(postId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "repost.read_state",
    "sequential",
    () => supabase
      .from("reposts")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not read your repost: ${readError.message}` };
  const result = await measureServerOperation(
    "social-action",
    current ? "repost.delete" : "repost.insert",
    "sequential",
    () => current
      ? supabase.from("reposts").delete().eq("post_id", postId).eq("user_id", user.id)
      : supabase.from("reposts").insert({ post_id: postId, user_id: user.id }),
    (response) => Boolean(response.error),
  );
  if (result.error) return { error: `Could not update your repost: ${result.error.message}` };
  return { success: true, value: current ? null : "reposted" };
}

export async function setPostReposted(postId: string, reposted: boolean): Promise<SocialBooleanActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const result = reposted
    ? await measureServerOperation(
      "social-action",
      "repost.set_added",
      "sequential",
      () => supabase.from("reposts").upsert(
        { post_id: postId, user_id: user.id },
        { onConflict: "post_id,user_id", ignoreDuplicates: true },
      ),
      (response) => Boolean(response.error),
    )
    : await measureServerOperation(
      "social-action",
      "repost.set_removed",
      "sequential",
      () => supabase.from("reposts").delete()
        .eq("post_id", postId)
        .eq("user_id", user.id),
      (response) => Boolean(response.error),
    );
  if (result.error) return { error: `Could not update your repost: ${result.error.message}` };
  return { success: true, value: reposted };
}

export async function createComment(
  postId: string,
  content: string,
  parentId?: string,
): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  if (parentId && !socialIdSchema.safeParse(parentId).success) return { error: "That reply could not be found." };
  const parsedContent = z.string().trim().min(1).max(1200).safeParse(content);
  if (!parsedContent.success) return { error: "Comments must contain between 1 and 1,200 characters." };
  const { supabase, error } = await getAuthenticatedClient();
  if (error) return { error };
  if (parentId) {
    const { data: parent, error: parentError } = await measureServerOperation(
      "social-action",
      "comment.verify_reply_target",
      "sequential",
      () => supabase
        .from("comments")
        .select("id, post_id, parent_id")
        .eq("id", parentId)
        .maybeSingle(),
      (result) => Boolean(result.error),
    );
    if (parentError) return { error: `Could not verify the reply target: ${parentError.message}` };
    if (!parent || parent.post_id !== postId || parent.parent_id !== null) {
      return { error: "Replies can only be added to a top-level comment on this post." };
    }
  }
  const { data, error: commentError } = await measureServerOperation(
    "social-action",
    "comment.create",
    "sequential",
    () => supabase.rpc("create_social_comment", {
      p_post_id: postId,
      p_content: parsedContent.data,
      ...(parentId ? { p_parent_id: parentId } : {}),
      p_mentions: extractMentions(parsedContent.data),
    }),
    (result) => Boolean(result.error),
  );
  if (commentError) return { error: `Could not add your comment: ${commentError.message}` };
  return { success: true, value: data };
}

export async function editComment(commentId: string, content: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(commentId).success) return { error: "That comment could not be found." };
  const parsedContent = z.string().trim().min(1).max(1200).safeParse(content);
  if (!parsedContent.success) return { error: "Comments must contain between 1 and 1,200 characters." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data, error: updateError } = await supabase
    .from("comments")
    .update({ content: parsedContent.data })
    .eq("id", commentId)
    .eq("author_id", user.id)
    .select("id")
    .maybeSingle();
  if (updateError) return { error: `Could not edit your comment: ${updateError.message}` };
  if (!data) return { error: "That comment is no longer available to edit." };
  return { success: true };
}

export async function deleteComment(commentId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(commentId).success) return { error: "That comment could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data, error: deleteError } = await supabase
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("author_id", user.id)
    .select("id")
    .maybeSingle();
  if (deleteError) return { error: `Could not delete your comment: ${deleteError.message}` };
  if (!data) return { error: "That comment is no longer available to delete." };
  return { success: true };
}

export async function toggleCommentReaction(commentId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(commentId).success) return { error: "That comment could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "comment_reaction.read_state",
    "sequential",
    () => supabase
      .from("comment_reactions")
      .select("comment_id")
      .eq("comment_id", commentId)
      .eq("user_id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not check your comment reaction: ${readError.message}` };
  const result = await measureServerOperation(
    "social-action",
    current ? "comment_reaction.delete" : "comment_reaction.insert",
    "sequential",
    () => current
      ? supabase.from("comment_reactions").delete()
        .eq("comment_id", commentId).eq("user_id", user.id)
      : supabase.from("comment_reactions")
        .insert({ comment_id: commentId, user_id: user.id }),
    (response) => Boolean(response.error),
  );
  if (result.error) return { error: `Could not save your comment reaction: ${result.error.message}` };
  return { success: true, value: current ? null : "liked" };
}

export async function setCommentReacted(commentId: string, reacted: boolean): Promise<SocialBooleanActionResult> {
  if (!socialIdSchema.safeParse(commentId).success) return { error: "That comment could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const result = reacted
    ? await measureServerOperation(
      "social-action",
      "comment_reaction.set_added",
      "sequential",
      () => supabase.from("comment_reactions").upsert(
        { comment_id: commentId, user_id: user.id },
        { onConflict: "comment_id,user_id", ignoreDuplicates: true },
      ),
      (response) => Boolean(response.error),
    )
    : await measureServerOperation(
      "social-action",
      "comment_reaction.set_removed",
      "sequential",
      () => supabase.from("comment_reactions").delete()
        .eq("comment_id", commentId)
        .eq("user_id", user.id),
      (response) => Boolean(response.error),
    );
  if (result.error) return { error: `Could not save your comment reaction: ${result.error.message}` };
  return { success: true, value: reacted };
}

export async function voteInPoll(postId: string, optionId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success || !socialIdSchema.safeParse(optionId).success) {
    return { error: "Choose a valid poll option." };
  }
  const { supabase, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { error: voteError } = await measureServerOperation(
    "social-action",
    "poll.vote",
    "sequential",
    () => supabase.rpc("vote_in_poll", {
      p_poll_id: postId,
      p_option_id: optionId,
    }),
    (result) => Boolean(result.error),
  );
  if (voteError) return { error: `Could not record your vote: ${voteError.message}` };
  return { success: true };
}

export async function reportPost(
  postId: string,
  reason: string,
  details: string,
): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(postId).success) return { error: "That post could not be found." };
  const parsed = z.object({
    reason: z.enum(["spam", "harassment", "unsafe", "misinformation", "copyright", "other"]),
    details: z.string().trim().max(1000),
  }).safeParse({ reason, details });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { error: reportError } = await supabase.from("reports").insert({
    reporter_id: user.id,
    post_id: postId,
    reason: parsed.data.reason,
    details: parsed.data.details || null,
  });
  if (reportError?.code === "23505") return { error: "You have already reported this post." };
  if (reportError) return { error: `Could not send your report: ${reportError.message}` };
  return { success: true };
}

export async function toggleFollow(profileId: string): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(profileId).success) return { error: "That profile could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  if (profileId === user.id) return { error: "You cannot follow your own profile." };

  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "follow.read_state",
    "sequential",
    () => supabase
      .from("follows")
      .select("status")
      .eq("follower_id", user.id)
      .eq("followed_id", profileId)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not check your follow status: ${readError.message}` };
  if (current) {
    const { error: deleteError } = await measureServerOperation(
      "social-action",
      "follow.delete",
      "sequential",
      () => supabase
        .from("follows")
        .delete()
        .eq("follower_id", user.id)
        .eq("followed_id", profileId),
      (result) => Boolean(result.error),
    );
    if (deleteError) return { error: `Could not unfollow this student: ${deleteError.message}` };
    return { success: true, value: null };
  }
  const { data: isPublic, error: visibilityError } = await measureServerOperation(
    "social-action",
    "follow.profile_visibility",
    "sequential",
    () => supabase.rpc("is_profile_public", { p_profile_id: profileId }),
    (result) => Boolean(result.error),
  );
  if (visibilityError) return { error: `Could not check this profile: ${visibilityError.message}` };
  const status = isPublic ? "active" : "pending";
  const { error: followError } = await measureServerOperation(
    "social-action",
    "follow.insert",
    "sequential",
    () => supabase.from("follows").insert({
      follower_id: user.id,
      followed_id: profileId,
      status,
    }),
    (result) => Boolean(result.error),
  );
  if (followError) {
    if (followError.code === "23503") return { error: "This profile is unavailable." };
    return { error: `Could not follow this student: ${followError.message}` };
  }
  return { success: true, value: status };
}

export async function setFollow(profileId: string, following: boolean): Promise<SocialActionResult> {
  if (!socialIdSchema.safeParse(profileId).success) return { error: "That profile could not be found." };
  const { supabase, user, error } = await getAuthenticatedClient();
  if (error) return { error };
  if (profileId === user.id) return { error: "You cannot follow your own profile." };

  if (!following) {
    const { error: deleteError } = await measureServerOperation(
      "social-action",
      "follow.set_removed",
      "sequential",
      () => supabase.from("follows")
        .delete()
        .eq("follower_id", user.id)
        .eq("followed_id", profileId),
      (result) => Boolean(result.error),
    );
    if (deleteError) return { error: `Could not unfollow this student: ${deleteError.message}` };
    return { success: true, value: null };
  }

  const { data: current, error: readError } = await measureServerOperation(
    "social-action",
    "follow.set_read_state",
    "sequential",
    () => supabase.from("follows")
      .select("status")
      .eq("follower_id", user.id)
      .eq("followed_id", profileId)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (readError) return { error: `Could not check your follow status: ${readError.message}` };
  if (current) return { success: true, value: current.status };

  const { data: isPublic, error: visibilityError } = await measureServerOperation(
    "social-action",
    "follow.set_profile_visibility",
    "sequential",
    () => supabase.rpc("is_profile_public", { p_profile_id: profileId }),
    (result) => Boolean(result.error),
  );
  if (visibilityError) return { error: `Could not check this profile: ${visibilityError.message}` };
  const status = isPublic ? "active" : "pending";
  const { error: insertError } = await measureServerOperation(
    "social-action",
    "follow.set_added",
    "sequential",
    () => supabase.from("follows").upsert(
      { follower_id: user.id, followed_id: profileId, status },
      { onConflict: "follower_id,followed_id", ignoreDuplicates: true },
    ),
    (result) => Boolean(result.error),
  );
  if (insertError) {
    if (insertError.code === "23503") return { error: "This profile is unavailable." };
    return { error: `Could not follow this student: ${insertError.message}` };
  }
  return { success: true, value: status };
}

export async function markNotificationsRead(ids: string[]): Promise<SocialActionResult> {
  const parsed = z.array(socialIdSchema).max(200).safeParse(ids);
  if (!parsed.success) return { error: "Choose valid notifications." };
  if (parsed.data.length === 0) return { success: true };
  const { supabase, error } = await getAuthenticatedClient();
  if (error) return { error };
  const { error: updateError } = await measureServerOperation(
    "social-action",
    "notifications.mark_read",
    "sequential",
    () => supabase.rpc("mark_notifications_read", { p_notification_ids: parsed.data }),
    (result) => Boolean(result.error),
  );
  if (updateError) return { error: `Could not update notifications: ${updateError.message}` };
  return { success: true };
}
