import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { PostCard } from "@/app/components/post-card";
import { getFeedPage } from "@/lib/social/data";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getAuthenticatedAppContext();

  const { data: post, error: postError } = await supabase
    .from("posts")
    .select("id, author_id, created_at")
    .eq("id", id)
    .maybeSingle();
  if (postError) throw new Error(`Could not load this post: ${postError.message}`);
  if (!post) notFound();

  const [newerPosts, sameTimeEarlierPosts] = await Promise.all([
    supabase.from("posts").select("id", { count: "exact", head: true })
      .eq("author_id", post.author_id).gt("created_at", post.created_at),
    supabase.from("posts").select("id", { count: "exact", head: true })
      .eq("author_id", post.author_id).eq("created_at", post.created_at).lt("id", post.id),
  ]);
  if (newerPosts.error) throw new Error(`Could not locate this post: ${newerPosts.error.message}`);
  if (sameTimeEarlierPosts.error) throw new Error(`Could not locate this post: ${sameTimeEarlierPosts.error.message}`);
  const offset = (newerPosts.count ?? 0) + (sameTimeEarlierPosts.count ?? 0);
  const { posts, reactionSummaryPromise } = await getFeedPage("profile", offset, post.author_id, 1, "post");
  const feedPost = posts.find((item) => item.id === post.id);
  if (!feedPost) notFound();

  return (
    <AppShell profile={profile} active={null}>
      <header className="post-page-header">
        <Link href="/home"><ArrowLeft size={14} /> Back to the front page</Link>
      </header>
      <PostCard
        initialPost={feedPost}
        currentUserId={user.id}
        socialMigrationPending={!feedPost.reaction_summary_available}
        reactionSummaryPromise={reactionSummaryPromise}
      />
    </AppShell>
  );
}
