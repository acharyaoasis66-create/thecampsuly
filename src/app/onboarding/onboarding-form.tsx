"use client";

import { startTransition, useActionState, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowUpRight, ImagePlus } from "lucide-react";
import type { FormState } from "../actions";
import { Avatar } from "@/app/components/avatar";
import { createClient as createBrowserClient } from "@/lib/supabase/browser";

const avatarExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const avatarSizeLimit = 3 * 1024 * 1024;

export function OnboardingForm({
  action,
  initialProfile,
  isEditing,
  userId,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  isEditing: boolean;
  userId: string;
  initialProfile: {
    username: string;
    full_name: string;
    institution_name: string | null;
    course: string | null;
    graduation_year: number | null;
    bio: string | null;
    avatar_url: string | null;
    interests: string[];
    skills: string[];
    is_public: boolean;
  };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const [avatarPreview, setAvatarPreview] = useState(initialProfile.avatar_url);
  const [avatarError, setAvatarError] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState<File | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setAvatarError("");

    if (selectedAvatar) {
      setAvatarUploading(true);
      try {
        const path = `${userId}/profile/${crypto.randomUUID()}.${avatarExtensions[selectedAvatar.type]}`;
        const { error: uploadError } = await createBrowserClient()
          .storage.from("campusly-avatars")
          .upload(path, selectedAvatar, {
            contentType: selectedAvatar.type,
            cacheControl: "3600",
            upsert: false,
          });
        if (uploadError) {
          throw new Error(uploadError.message);
        }
        formData.set("avatarPath", path);
      } catch (uploadError) {
        setAvatarError(uploadError instanceof Error
          ? `Could not upload your profile picture: ${uploadError.message}`
          : "Could not upload your profile picture. Please try again.");
        return;
      } finally {
        setAvatarUploading(false);
      }
    }

    startTransition(() => formAction(formData));
  }

  useEffect(() => {
    if (!avatarPreview || avatarPreview === initialProfile.avatar_url) return;
    return () => URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview, initialProfile.avatar_url]);

  function chooseAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setAvatarError("");
    if (!file) return;
    if (!avatarExtensions[file.type]) {
      setAvatarError("Choose a JPG, PNG, or WebP image.");
      event.currentTarget.value = "";
      setSelectedAvatar(null);
      setAvatarPreview(initialProfile.avatar_url);
      return;
    }
    if (file.size > avatarSizeLimit) {
      setAvatarError("Choose an image smaller than 3 MB.");
      event.currentTarget.value = "";
      setSelectedAvatar(null);
      setAvatarPreview(initialProfile.avatar_url);
      return;
    }
    setSelectedAvatar(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  return (
    <form action={formAction} onSubmit={submit} className="auth-form">
      <label>
        Choose a username
        <input name="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" placeholder="e.g. sam_builds" defaultValue={initialProfile.username} />
        <small>Letters, numbers, and underscores. Your public profile address.</small>
      </label>
      <label>
        Name
        <input name="fullName" required minLength={1} maxLength={80} defaultValue={initialProfile.full_name} autoComplete="name" />
      </label>
      <div className="profile-avatar-picker">
        <Avatar name={initialProfile.full_name} src={avatarPreview} size="large" />
        <div className="profile-avatar-picker-copy">
          <strong>Your profile picture <span className="optional-label">Optional</span></strong>
          <small>A familiar face makes it easier for your campus to find you.</small>
          <label className="button button-outline profile-avatar-button">
            <ImagePlus size={15} /> <span>Choose a photo</span>
            <input
              className="profile-avatar-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="profile-avatar-help"
              onChange={chooseAvatar}
              disabled={pending || avatarUploading}
            />
          </label>
          <small id="profile-avatar-help">JPG, PNG, or WebP · up to 3 MB. Your photo is shown with your profile.</small>
          {avatarError && <small className="profile-avatar-error" role="alert">{avatarError}</small>}
        </div>
      </div>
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
      <button className="button button-signal auth-submit" type="submit" disabled={pending || avatarUploading}>
        {avatarUploading ? "Uploading photo…" : pending ? "Saving…" : isEditing ? "Save profile" : "Create my profile"} <ArrowUpRight size={16} />
      </button>
    </form>
  );
}
