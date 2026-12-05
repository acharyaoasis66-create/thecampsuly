"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string };

const credentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
});

const avatarFileNamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

function isOwnedAvatarPath(path: string, userId: string) {
  const [ownerId, folder, fileName, ...extraSegments] = path.split("/");
  return ownerId === userId
    && folder === "profile"
    && extraSegments.length === 0
    && avatarFileNamePattern.test(fileName ?? "");
}

export async function signIn(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!isSupabaseConfigured()) {
    return { error: "Authentication is not configured yet. Add the Supabase URL and publishable key to .env.local." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error?.code === "invalid_credentials") {
    return { error: "That email and password combination didn’t work. Check both and try again." };
  }
  if (error?.code === "email_not_confirmed") {
    return { error: "Please verify your email using the link we sent before signing in." };
  }
  if (error) return { error: error.message };
  redirect("/home");
}

export async function signUp(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = credentialsSchema.extend({
    name: z.string().trim().min(1, "Enter your name.").max(80),
  }).safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    name: formData.get("name"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!isSupabaseConfigured()) {
    return { error: "Authentication is not configured yet. Add the Supabase URL and publishable key to .env.local." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.name } },
  });
  if (error) return { error: error.message };
  if (!data.session) {
    return { message: "Check your inbox to verify your email, then sign in to continue." };
  }
  redirect("/onboarding");
}

const onboardingSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/, "Use letters, numbers, and underscores only."),
  fullName: z.string().trim().min(1, "Enter your name.").max(80),
  institution: z.string().trim().max(120),
  course: z.string().trim().max(120),
  graduationYear: z.coerce.number().int().min(2020).max(2040).optional(),
  bio: z.string().trim().max(240),
  interests: z.string().trim().max(500).transform(parseProfileList).refine((items) => items.length <= 12, "Add no more than 12 interests."),
  skills: z.string().trim().max(500).transform(parseProfileList).refine((items) => items.length <= 12, "Add no more than 12 skills."),
  isPublic: z.boolean(),
});

function parseProfileList(value: string) {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

export async function saveOnboarding(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!isSupabaseConfigured()) {
    return { error: "Authentication is not configured. Add the Supabase URL and publishable key before creating a profile." };
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError && authError.name !== "AuthSessionMissingError") {
    return { error: `Could not verify your session: ${authError.message}` };
  }
  if (!user) return { error: "Your session has expired. Sign in again to continue." };

  const submittedAvatarPath = formData.get("avatarPath");
  const avatarPath = typeof submittedAvatarPath === "string" && submittedAvatarPath
    ? submittedAvatarPath
    : null;
  if (submittedAvatarPath && (!avatarPath || !isOwnedAvatarPath(avatarPath, user.id))) {
    return { error: "Your profile picture could not be verified. Choose it again and retry." };
  }

  async function returnWithAvatarCleanup(message: string): Promise<FormState> {
    if (!avatarPath) return { error: message };
    const { error: cleanupError } = await supabase.storage
      .from("campusly-avatars")
      .remove([avatarPath]);
    return {
      error: cleanupError
        ? `${message} The new picture also could not be removed: ${cleanupError.message}`
        : message,
    };
  }

  const parsed = onboardingSchema.safeParse({
    username: formData.get("username"),
    fullName: formData.get("fullName"),
    institution: formData.get("institution"),
    course: formData.get("course"),
    graduationYear: formData.get("graduationYear") || undefined,
    bio: formData.get("bio"),
    interests: formData.get("interests"),
    skills: formData.get("skills"),
    isPublic: formData.get("isPublic") === "on",
  });
  if (!parsed.success) {
    return returnWithAvatarCleanup(parsed.error.issues[0].message);
  }

  const { data: existingProfile, error: profileLookupError } = await supabase
    .from("profiles")
    .select("id, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  if (profileLookupError) {
    return returnWithAvatarCleanup(`Could not check your profile: ${profileLookupError.message}`);
  }

  let avatarUrl = existingProfile?.avatar_url ?? null;
  if (avatarPath) {
    avatarUrl = supabase.storage.from("campusly-avatars").getPublicUrl(avatarPath).data.publicUrl;
  }

  const profileValues = {
    username: parsed.data.username,
    full_name: parsed.data.fullName,
    institution_name: parsed.data.institution || null,
    course: parsed.data.course || null,
    graduation_year: parsed.data.graduationYear ?? null,
    bio: parsed.data.bio || null,
    avatar_url: avatarUrl,
    interests: parsed.data.interests,
    skills: parsed.data.skills,
    is_public: parsed.data.isPublic,
  };
  const { error: profileWriteError } = existingProfile
    ? await supabase.from("profiles").update(profileValues).eq("id", user.id)
    : await supabase.from("profiles").insert({ id: user.id, ...profileValues });
  if (profileWriteError) {
    const message = profileWriteError.code === "23505"
      ? "That username is already taken. Try another."
      : `Could not save your profile: ${profileWriteError.message}`;
    return returnWithAvatarCleanup(message);
  }

  redirect("/home?profile=updated");
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(`Could not sign out: ${error.message}`);
  }
  redirect("/");
}
