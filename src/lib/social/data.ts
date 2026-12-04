import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type FeedMode = "for_you" | "following" | "campus" | "profile";
export type PostReactionType =
  | "like"
  | "love"
  | "haha"
  | "wow"
  | "sad"
  | "insightful"
  | "celebrate"
  | "support";
type FeedRow = Awaited<ReturnType<typeof loadFeedRows>>[number];

export type FeedMedia = {
  id: string;
  storage_path: string;
  alt_text: string | null;
  sort_order: number;
  signed_url: string;
};

export type PollOption = {
  id: string;
  option_text: string;
  position: number;
  vote_count: number;
  voted: boolean;
};

export type FeedPoll = {
  closes_at: string | null;
  options: PollOption[];
};

export type FeedReactionSummary = {
  reaction_type: PostReactionType;
  reaction_count: number;
};

export type FeedPost = Omit<
  FeedRow,
  "author_avatar_url" | "link_url" | "media" | "poll" | "my_reaction"
> & {
  author_avatar_url: string | null;
  link_url: string | null;
  my_reaction: string | null;
  media: FeedMedia[];
  poll: FeedPoll | null;
  reaction_summary: FeedReactionSummary[];
  reaction_summary_available: boolean;
};

export type FeedPage = {
  posts: FeedPost[];
  nextOffset: number | null;
};

const feedPageSize = 20;
const reactionTypes: readonly PostReactionType[] = [
  "like",
  "love",
  "haha",
  "wow",
  "sad",
  "insightful",
  "celebrate",
  "support",
];

function isPostReactionType(value: string): value is PostReactionType {
  return reactionTypes.some((type) => type === value);
}

function isJsonObject(value: Json): value is { [key: string]: Json | undefined } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readFeedMedia(value: Json): Omit<FeedMedia, "signed_url">[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isJsonObject(item)) return [];
    const { id, storage_path: storagePath, alt_text: altText, sort_order: sortOrder } = item;
    if (typeof id !== "string" || typeof storagePath !== "string" || typeof sortOrder !== "number") {
      return [];
    }
    return [{
      id,
      storage_path: storagePath,
      alt_text: typeof altText === "string" ? altText : null,
      sort_order: sortOrder,
    }];
  });
}

function readPoll(value: Json): FeedPoll | null {
  if (!isJsonObject(value) || !Array.isArray(value.options)) return null;
  const options = value.options.flatMap((item) => {
    if (!isJsonObject(item)) return [];
    const { id, option_text: optionText, position, vote_count: voteCount, voted } = item;
    if (
      typeof id !== "string" ||
      typeof optionText !== "string" ||
      typeof position !== "number" ||
      typeof voteCount !== "number"
    ) {
      return [];
    }
    return [{ id, option_text: optionText, position, vote_count: voteCount, voted: voted === true }];
  });
  return {
    closes_at: typeof value.closes_at === "string" ? value.closes_at : null,
    options,
  };
}

async function loadFeedRows(mode: FeedMode, offset: number, authorId?: string, pageSize = feedPageSize) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_feed_posts", {
    p_mode: mode,
    p_offset: offset,
    p_limit: pageSize,
    ...(authorId ? { p_author_id: authorId } : {}),
  });
  if (error) throw new Error(`Could not load posts: ${error.message}`);
  return data;
}

export async function getFeedPage(
  mode: FeedMode,
  offset = 0,
  authorId?: string,
  pageSize = feedPageSize,
): Promise<FeedPage> {
  const rows = await loadFeedRows(mode, offset, authorId, pageSize);
  const mediaByPost = new Map<string, Omit<FeedMedia, "signed_url">[]>();
  const allPaths = new Set<string>();

  for (const row of rows) {
    const media = readFeedMedia(row.media);
    mediaByPost.set(row.id, media);
    media.forEach((item) => allPaths.add(item.storage_path));
  }

  const supabase = await createClient();
  const [summaryResult, signedResult] = await Promise.all([
    rows.length > 0
      ? supabase.rpc("get_post_reaction_summary", { p_post_ids: rows.map((row) => row.id) })
      : Promise.resolve({ data: null, error: null }),
    allPaths.size > 0
      ? supabase.storage
        .from("thebook-post-media")
        .createSignedUrls([...allPaths], 900)
      : Promise.resolve({ data: null, error: null }),
  ]);
  const reactionSummaryUnavailable = summaryResult.error?.code === "PGRST202";
  if (summaryResult.error && !reactionSummaryUnavailable) {
    throw new Error(`Could not load post reactions: ${summaryResult.error.message}`);
  }
  if (signedResult.error) {
    throw new Error(`Could not open post media: ${signedResult.error.message}`);
  }

  const signedUrls = new Map<string, string>();
  if (signedResult.data) {
    for (const file of signedResult.data) {
      const signedUrl = file.signedUrl ?? file.signedURL;
      if (file.error || !file.path || !signedUrl) {
        throw new Error(`Could not open post media${file.error ? `: ${file.error}` : "."}`);
      }
      signedUrls.set(file.path, signedUrl);
    }
  }

  const summariesByPost = new Map<string, FeedReactionSummary[]>();
  for (const summary of summaryResult.data ?? []) {
    if (!isPostReactionType(summary.reaction_type)) continue;
    const summaries = summariesByPost.get(summary.post_id) ?? [];
    summaries.push({
      reaction_type: summary.reaction_type,
      reaction_count: summary.reaction_count,
    });
    summariesByPost.set(summary.post_id, summaries);
  }

  const posts = rows.map((row): FeedPost => ({
    ...row,
    author_avatar_url: row.author_avatar_url || null,
    link_url: row.link_url || null,
    media: (mediaByPost.get(row.id) ?? []).map((item) => {
      const signedUrl = signedUrls.get(item.storage_path);
      if (!signedUrl) throw new Error("A post image did not receive a signed URL.");
      return { ...item, signed_url: signedUrl };
    }),
    poll: readPoll(row.poll),
    reaction_summary: summariesByPost.get(row.id) ?? [],
    reaction_summary_available: !reactionSummaryUnavailable,
  }));
  return {
    posts,
    nextOffset: rows.length === pageSize ? offset + rows.length : null,
  };
}
