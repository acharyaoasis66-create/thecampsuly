"use client";

import Link from "next/link";
import { useState } from "react";
import { useOptimisticMutation } from "./use-optimistic-mutation";

type Props = {
  action: (formData: FormData) => Promise<void>;
  deactivateAction?: (formData: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  pendingLabel: string;
  completedLabel?: string;
  deactivateLabel?: string;
  deactivatePendingLabel?: string;
  completedHref?: string;
  className: string;
  initialActive?: boolean;
};

export function OptimisticActionButton({
  action,
  deactivateAction,
  fields,
  label,
  pendingLabel,
  completedLabel = label,
  deactivateLabel = completedLabel,
  deactivatePendingLabel = pendingLabel,
  completedHref,
  className,
  initialActive = false,
}: Props) {
  const [error, setError] = useState("");
  const mutation = useOptimisticMutation(
    initialActive,
    async (active) => {
      const formData = new FormData();
      for (const [name, value] of Object.entries(fields)) formData.set(name, value);
      if (active) await action(formData);
      else if (deactivateAction) await deactivateAction(formData);
      return { value: active };
    },
    {
      onError: setError,
      onClearError: () => setError(""),
    },
  );

  if (mutation.value && !mutation.pending && completedHref) {
    return <Link className={className} href={completedHref}>{completedLabel}</Link>;
  }

  return (
    <span className="optimistic-action">
      <button
        className={className}
        type="button"
        onClick={() => mutation.update((current) => !current)}
        disabled={mutation.pending || (mutation.value && !deactivateAction)}
        aria-busy={mutation.pending || undefined}
      >
        {mutation.pending
          ? mutation.value ? pendingLabel : deactivatePendingLabel
          : mutation.value ? deactivateAction ? deactivateLabel : completedLabel : label}
      </button>
      {error && (
        <span className="optimistic-action-error" role="alert">
          {error} <button className="text-button" type="button" onClick={mutation.retry}>Try again</button>
        </span>
      )}
    </span>
  );
}
