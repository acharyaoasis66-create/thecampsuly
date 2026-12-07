"use client";

import Image from "next/image";
import Link from "next/link";
import { use } from "react";
import type { FeedMediaLoad } from "@/lib/social/data";

export function ExploreLeadMedia({
  promise,
  storagePath,
  postId,
  alt,
}: {
  promise: Promise<FeedMediaLoad>;
  storagePath: string;
  postId: string;
  alt: string;
}) {
  const result = use(promise);
  const signedUrl = result.urls[storagePath];
  if (result.error || !signedUrl) {
    return <div className="explore-lead-media" role="status" aria-label="Post image unavailable" />;
  }
  return (
    <Link className="explore-lead-media" href={`/post/${postId}`} aria-label="Open featured post">
      <Image
        src={signedUrl}
        alt={alt}
        fill
        unoptimized
        sizes="(max-width: 700px) 100vw, 680px"
        loading="eager"
        fetchPriority="high"
      />
    </Link>
  );
}
