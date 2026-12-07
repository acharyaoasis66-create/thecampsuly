"use client";

import { useState, type FormEvent } from "react";
import { submitTrackOpportunity } from "@/app/ecosystem-actions";
import { useOptimisticMutation } from "./use-optimistic-mutation";

const statuses = [
  ["interested", "Interested"],
  ["applied", "Applied"],
  ["in_progress", "In progress"],
  ["offered", "Offered"],
  ["rejected", "Rejected"],
  ["withdrawn", "Withdrawn"],
] as const;

type OpportunityStatus = (typeof statuses)[number][0];

function readStatus(value: string): OpportunityStatus | null {
  return statuses.find(([status]) => status === value)?.[0] ?? null;
}

export function OpportunityTrackingForm({
  opportunityId,
  initialStatus,
}: {
  opportunityId: string;
  initialStatus: string;
}) {
  const validStatus = readStatus(initialStatus);
  if (!validStatus) {
    return <p className="form-message form-error" role="alert">This application status is not supported.</p>;
  }
  return <OpportunityTrackingFormState opportunityId={opportunityId} initialStatus={validStatus} />;
}

function OpportunityTrackingFormState({
  opportunityId,
  initialStatus,
}: {
  opportunityId: string;
  initialStatus: OpportunityStatus;
}) {
  const [selectedStatus, setSelectedStatus] = useState(initialStatus);
  const [error, setError] = useState("");
  const mutation = useOptimisticMutation<OpportunityStatus>(
    initialStatus,
    async (status) => {
      const formData = new FormData();
      formData.set("opportunityId", opportunityId);
      formData.set("status", status);
      await submitTrackOpportunity(formData);
      return { value: status };
    },
    {
      onChange: setSelectedStatus,
      onError: setError,
      onClearError: () => setError(""),
    },
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.update(selectedStatus);
  }

  return (
    <form className="tracking-form" onSubmit={submit}>
      <label>Application status
        <select
          name="status"
          value={selectedStatus}
          onChange={(event) => setSelectedStatus(event.target.value as OpportunityStatus)}
        >
          {statuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      <button className="button button-dark" type="submit" aria-busy={mutation.pending || undefined}>
        {mutation.pending ? "Saving…" : "Update status"}
      </button>
      {error && (
        <p className="form-message form-error" role="alert">
          {error} <button className="text-button" type="button" onClick={mutation.retry}>Try again</button>
        </p>
      )}
    </form>
  );
}
