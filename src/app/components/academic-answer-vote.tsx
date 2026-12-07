"use client";

import { ThumbsUp } from "lucide-react";
import { useState } from "react";
import { voteAcademicAnswer } from "@/app/ecosystem-actions";
import { useOptimisticMutation } from "./use-optimistic-mutation";

export function AcademicAnswerVote({
  answerId,
  initialCount,
  initialVoted,
}: {
  answerId: string;
  initialCount: number;
  initialVoted: boolean;
}) {
  const [error, setError] = useState("");
  const mutation = useOptimisticMutation(
    { voted: initialVoted, count: initialCount },
    async (state) => {
      if (!state.voted) return { value: state };
      try {
        const formData = new FormData();
        formData.set("answerId", answerId);
        await voteAcademicAnswer(formData);
        return { value: state };
      } catch (voteError) {
        return {
          error: voteError instanceof Error ? voteError.message : "Could not vote for this answer.",
        };
      }
    },
    {
      onError: setError,
      onClearError: () => setError(""),
    },
  );

  return (
    <span className="answer-vote-control">
      <button
        className={`icon-link${mutation.value.voted ? " is-selected" : ""}`}
        type="button"
        disabled={mutation.value.voted || mutation.pending}
        aria-busy={mutation.pending || undefined}
        aria-pressed={mutation.value.voted}
        onClick={() => mutation.update((current) => ({ voted: true, count: current.count + 1 }))}
        aria-label={mutation.value.voted ? "You marked this answer helpful" : "Mark answer helpful"}
      >
        <ThumbsUp size={15} /> Helpful · {mutation.value.count}
      </button>
      {error && <span className="form-message form-error" role="alert">{error} <button className="text-button" type="button" onClick={mutation.retry}>Try again</button></span>}
    </span>
  );
}
