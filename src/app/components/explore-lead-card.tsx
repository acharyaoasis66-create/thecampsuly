import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { FeedPost } from "@/lib/social/data";
import { Avatar } from "./avatar";

export interface ExploreLeadCardProps {
  readonly post: FeedPost;
}

const postLabels: Record<string, string> = {
  achievement: "MILESTONE",
  image: "PHOTO NOTE",
  link: "LINK NOTE",
  poll: "QUICK POLL",
  project: "PROJECT NOTE",
  question: "QUESTION",
  text: "STUDENT NOTE",
};

export function ExploreLeadCard({ post }: ExploreLeadCardProps) {
  const label = postLabels[post.post_type] ?? "STUDENT NOTE";
  const excerpt = post.content.trim();

  return (
    <article className="explore-lead">
      {post.media[0] && (
        <Link className="explore-lead-media" href={`/post/${post.id}`} aria-label={`Open ${label.toLowerCase()} by @${post.author_username}`}>
          <Image
            src={post.media[0].signed_url}
            alt={post.media[0].alt_text ?? ""}
            fill
            unoptimized
            sizes="(max-width: 700px) 100vw, 680px"
            loading="eager"
            fetchPriority="high"
          />
        </Link>
      )}
      <div className="explore-lead-copy">
        <div className="explore-lead-byline">
          <Avatar name={post.author_username} src={post.author_avatar_url} size="small" />
          <span>
            <strong>@{post.author_username}</strong>
            <small>{label}</small>
          </span>
        </div>
        {excerpt && (
          <Link className="explore-lead-title" href={`/post/${post.id}`}>
            {excerpt}
          </Link>
        )}
        <div className="explore-lead-footer">
          <span>{post.reaction_count} reactions</span>
          <Link href={`/post/${post.id}`}>Read the post <ArrowUpRight size={14} /></Link>
        </div>
      </div>
    </article>
  );
}
