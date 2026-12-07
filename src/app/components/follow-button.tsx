"use client";

import { useEffect, useState } from "react";
import { setFollow } from "../social-actions";
import { measureClientOperation, recordOptimisticFeedback } from "./performance-metrics";
import { useOptimisticMutation } from "./use-optimistic-mutation";

export function FollowButton({
  profileId,
  initialStatus,
  isPublic,
}: {
  profileId: string;
  initialStatus: string | null;
  isPublic: boolean;
}) {
  const [error, setError] = useState("");
  const mutation = useOptimisticMutation(
    initialStatus,
    async (value) => measureClientOperation(
      "profile",
      "follow",
      () => setFollow(profileId, Boolean(value)),
      (response) => Boolean(response.error),
    ),
    {
      onChange: (value, previous) => {
        const previousActive = previous === "active";
        const nextActive = value === "active";
        if (previousActive !== nextActive) {
          window.dispatchEvent(new CustomEvent("campusly:profile-follow-change", {
            detail: { profileId, delta: nextActive ? 1 : -1 },
          }));
        }
      },
      onError: setError,
      onClearError: () => setError(""),
    },
  );
  const status = mutation.value;

  function handleToggle() {
    recordOptimisticFeedback("profile.follow");
    mutation.update((current) => current ? null : isPublic ? "active" : "pending");
  }

  const label = status === "pending" ? "Request sent" : status === "active" ? "Following" : "Follow";
  return (
    <div className="follow-control">
      <button
        className={`button ${status ? "button-following" : "button-signal"}`}
        type="button"
        onClick={handleToggle}
        aria-busy={mutation.pending || undefined}
        aria-label={status === "pending" ? "Cancel follow request" : status === "active" ? "Unfollow this student" : "Follow this student"}
      >
        {status === "pending" ? "Cancel request" : label}
      </button>
      {error && (
        <span className="follow-error" role="alert">
          {error} <button className="text-button" type="button" onClick={mutation.retry}>Try again</button>
        </span>
      )}
    </div>
  );
}

export function ProfileFollowerCount({
  profileId,
  initialCount,
}: {
  profileId: string;
  initialCount: number;
}) {
  const [count, setCount] = useState(initialCount);
  useEffect(() => {
    const handleChange = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { profileId?: string; delta?: number } | null;
      if (detail?.profileId !== profileId || typeof detail.delta !== "number") return;
      setCount((current) => Math.max(0, current + detail.delta!));
    };
    window.addEventListener("campusly:profile-follow-change", handleChange);
    return () => window.removeEventListener("campusly:profile-follow-change", handleChange);
  }, [profileId]);
  return <strong>{count}</strong>;
}
