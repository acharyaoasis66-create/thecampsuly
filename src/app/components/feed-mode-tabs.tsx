"use client";

import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";

const feedModes = [
  { id: "for_you", label: "For you" },
  { id: "following", label: "Following" },
  { id: "campus", label: "Campus" },
] as const;

export interface FeedModeTabsProps {
  readonly mode: (typeof feedModes)[number]["id"];
}

function shouldOptimisticallySelect(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function FeedModeTabs({ mode }: FeedModeTabsProps) {
  const [optimisticSelection, setOptimisticSelection] = useState<{
    from: FeedModeTabsProps["mode"];
    to: FeedModeTabsProps["mode"];
  } | null>(null);
  const selectedMode = optimisticSelection?.from === mode ? optimisticSelection.to : mode;

  useEffect(() => {
    if (!optimisticSelection) return;
    const timeout = window.setTimeout(() => setOptimisticSelection(null), 8000);
    return () => window.clearTimeout(timeout);
  }, [optimisticSelection]);

  return (
    <>
      <nav className="feed-tabs" aria-label="Feed selection" aria-busy={selectedMode !== mode}>
        {feedModes.map((feed) => (
          <Link
            className={`feed-tab${selectedMode === feed.id ? " is-selected" : ""}`}
            href={`/home?feed=${feed.id}`}
            key={feed.id}
            aria-current={selectedMode === feed.id ? "page" : undefined}
            onClick={(event) => {
              if (shouldOptimisticallySelect(event)) {
                setOptimisticSelection({ from: mode, to: feed.id });
              }
            }}
          >
            {feed.label}
          </Link>
        ))}
      </nav>
      {selectedMode !== mode && (
        <p className="feed-tabs-status" role="status" aria-live="polite">
          Updating your feed…
        </p>
      )}
    </>
  );
}
