import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { measureServerOperation } from "@/lib/performance/server";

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
  reactionSummaryPromise?: Promise<FeedReactionSummaryLoad>;
  mediaPromise?: Promise<FeedMediaLoad>;
};

export type FeedMediaLoad = {
  urls: Record<string, string>;
  error?: string;
};

export type FeedReactionSummaryLoad = {
  available: boolean;
  error?: string;
  summariesByPost: Record<string, FeedReactionSummary[]>;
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

export function isPostReactionType(value: string): value is PostReactionType {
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

async function loadFeedRows(
  mode: FeedMode,
  offset: number,
  authorId: string | undefined,
  pageSize: number,
  route: string,
) {
  const supabase = await createClient();
  const { data, error } = await measureServerOperation(
    route,
    "feed.query",
    "sequential",
    () => supabase.rpc("get_feed_posts", {
      p_mode: mode,
      p_offset: offset,
      p_limit: pageSize,
      ...(authorId ? { p_author_id: authorId } : {}),
    }),
    (result) => Boolean(result.error),
  );
  if (error) throw new Error(`Could not load posts: ${error.message}`);
  return data;
}

export async function getFeedPage(
  mode: FeedMode,
  offset = 0,
  authorId?: string,
  pageSize = feedPageSize,
  route = "feed",
  includeReactionSummary = true,
  deferMedia = false,
): Promise<FeedPage> {
  const rows = await loadFeedRows(mode, offset, authorId, pageSize, route);
  const mediaByPost = new Map<string, Omit<FeedMedia, "signed_url">[]>();
  const allPaths = new Set<string>();

  for (const row of rows) {
    const media = readFeedMedia(row.media);
    mediaByPost.set(row.id, media);
    media.forEach((item) => allPaths.add(item.storage_path));
  }

  const supabase = await createClient();
  const reactionSummaryPromise = includeReactionSummary && rows.length > 0
    ? measureServerOperation(
      route,
      "feed.reaction_summary",
      "parallel",
      () => supabase.rpc("get_post_reaction_summary", { p_post_ids: rows.map((row) => row.id) }),
      (result) => Boolean(result.error),
    ).then(({ data, error }): FeedReactionSummaryLoad => {
      if (error?.code === "PGRST202") {
        return { available: false, summariesByPost: {} };
      }
      if (error) {
        return { available: true, error: "Reaction details could not be loaded.", summariesByPost: {} };
      }
      const summariesByPost: Record<string, FeedReactionSummary[]> = {};
      for (const summary of data ?? []) {
        if (!isPostReactionType(summary.reaction_type)) continue;
        const summaries = summariesByPost[summary.post_id] ?? [];
        summaries.push({
          reaction_type: summary.reaction_type,
          reaction_count: summary.reaction_count,
        });
        summariesByPost[summary.post_id] = summaries;
      }
      return { available: true, summariesByPost };
    }).catch((): FeedReactionSummaryLoad => ({
      available: true,
      error: "Reaction details could not be loaded.",
      summariesByPost: {},
    }))
    : Promise.resolve({ available: true, summariesByPost: {} });
  const mediaPromise: Promise<FeedMediaLoad> = allPaths.size > 0
    ? measureServerOperation(
      route,
      "feed.signed_url_generation",
      "sequential",
      () => supabase.storage
        .from("thebook-post-media")
        .createSignedUrls([...allPaths], 900),
      (result) => Boolean(result.error),
    ).then(({ data, error }): FeedMediaLoad => {
      if (error) throw new Error(`Could not open post media: ${error.message}`);
      const urls: Record<string, string> = {};
      for (const file of data ?? []) {
        const signedUrl = file.signedUrl ?? file.signedURL;
        if (file.error || !file.path || !signedUrl) {
        throw new Error(`Could not open post media${file.error ? `: ${file.error}` : "."}`);
        }
        urls[file.path] = signedUrl;
      }
      return { urls };
    })
    : Promise.resolve({ urls: {} });

  const resolvedMediaPromise = deferMedia
    ? mediaPromise.catch((): FeedMediaLoad => ({ urls: {}, error: "Post images could not be loaded." }))
    : mediaPromise;
  const mediaLoad = deferMedia ? null : await resolvedMediaPromise;
  if (mediaLoad?.error) throw new Error(mediaLoad.error);

  const posts = rows.map((row): FeedPost => ({
    ...row,
    author_avatar_url: row.author_avatar_url || null,
    link_url: row.link_url || null,
    media: (mediaByPost.get(row.id) ?? []).map((item) => {
      const signedUrl = mediaLoad?.urls[item.storage_path];
      if (!deferMedia && !signedUrl) throw new Error("A post image did not receive a signed URL.");
      return { ...item, signed_url: signedUrl ?? "" };
    }),
    poll: readPoll(row.poll),
    reaction_summary: [],
    reaction_summary_available: true,
  }));
  return {
    posts,
    nextOffset: rows.length === pageSize ? offset + rows.length : null,
    reactionSummaryPromise,
    ...(deferMedia ? { mediaPromise: resolvedMediaPromise } : {}),
  };
}
