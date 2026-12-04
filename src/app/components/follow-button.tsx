"use client";

import { useState } from "react";
import { toggleFollow } from "../social-actions";

export function FollowButton({
  profileId,
  initialStatus,
}: {
  profileId: string;
  initialStatus: string | null;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleToggle() {
    if (pending) return;
    setPending(true);
    setError("");
    const previous = status;
    setStatus(status ? null : "active");
    try {
      const result = await toggleFollow(profileId);
      if (result.error) {
        setStatus(previous);
        setError(result.error);
      } else {
        setStatus(result.value ?? null);
      }
    } catch (actionError) {
      setStatus(previous);
      setError(actionError instanceof Error ? actionError.message : "Could not update your follow.");
    } finally {
      setPending(false);
    }
  }

  const label = status === "pending" ? "Request sent" : status === "active" ? "Following" : "Follow";
  return (
    <div className="follow-control">
      <button
        className={`button ${status ? "button-following" : "button-signal"}`}
        type="button"
        onClick={handleToggle}
        disabled={pending}
        aria-label={status === "pending" ? "Cancel follow request" : status === "active" ? "Unfollow this student" : "Follow this student"}
      >
        {pending ? "Updating…" : status === "pending" ? "Cancel request" : label}
      </button>
      {error && <span className="follow-error" role="alert">{error}</span>}
    </div>
  );
}
