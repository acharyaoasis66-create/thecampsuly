"use client";

import { useActionState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { FormState } from "../actions";

export function OnboardingForm({
  action,
  initialProfile,
  isEditing,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  isEditing: boolean;
  initialProfile: {
    username: string;
    full_name: string;
    institution_name: string | null;
    course: string | null;
    graduation_year: number | null;
    bio: string | null;
    interests: string[];
    skills: string[];
    is_public: boolean;
  };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});

  return (
    <form action={formAction} className="auth-form">
      <label>
        Choose a username
        <input name="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" placeholder="e.g. sam_builds" defaultValue={initialProfile.username} />
        <small>Letters, numbers, and underscores. Your public profile address.</small>
      </label>
      <label>
        Name
        <input name="fullName" required minLength={1} maxLength={80} defaultValue={initialProfile.full_name} autoComplete="name" />
      </label>
      <details className="onboarding-optional-fields" open={isEditing}>
        <summary>{isEditing ? "Profile details" : "Add a little more (optional)"}</summary>
        <label>
          College or university <span className="optional-label">Optional</span>
          <input name="institution" maxLength={120} placeholder="e.g. North Coast University" defaultValue={initialProfile.institution_name ?? ""} />
        </label>
        <div className="field-pair">
          <label>
            Course or field <span className="optional-label">Optional</span>
            <input name="course" maxLength={120} placeholder="e.g. Environmental science" defaultValue={initialProfile.course ?? ""} />
          </label>
          <label>
            Graduation year <span className="optional-label">Optional</span>
            <input name="graduationYear" type="number" min={2020} max={2040} placeholder="2028" defaultValue={initialProfile.graduation_year ?? ""} />
          </label>
        </div>
        <label>
          A line about you <span className="optional-label">Optional</span>
          <textarea name="bio" maxLength={240} rows={3} placeholder="What are you learning, making, or curious about?" defaultValue={initialProfile.bio ?? ""} />
        </label>
        <label>
          Interests <span className="optional-label">Optional · comma-separated</span>
          <input name="interests" maxLength={500} placeholder="Design, robotics, climate" defaultValue={initialProfile.interests.join(", ")} />
        </label>
        <label>
          Skills <span className="optional-label">Optional · comma-separated</span>
          <input name="skills" maxLength={500} placeholder="Writing, Python, photography" defaultValue={initialProfile.skills.join(", ")} />
        </label>
        <label className="privacy-toggle">
          <input name="isPublic" type="checkbox" defaultChecked={initialProfile.is_public} />
          <span><strong>Public profile</strong><small>Other signed-in students can find your profile and posts. You can change this anytime.</small></span>
        </label>
      </details>
      {state.error && <p className="form-message form-error" role="alert">{state.error}</p>}
      <button className="button button-signal auth-submit" type="submit" disabled={pending}>
        {pending ? "Saving…" : isEditing ? "Save profile" : "Create my profile"} <ArrowUpRight size={16} />
      </button>
    </form>
  );
}
