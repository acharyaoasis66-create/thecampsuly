import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { measureServerOperation } from "@/lib/performance/server";

export const getAuthenticatedAppContext = cache(async () => {
  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const { data: { user }, error: authError } = await measureServerOperation(
    "authenticated-layout",
    "auth.verify_user",
    "sequential",
    () => supabase.auth.getUser(),
    (result) => Boolean(result.error),
  );
  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error(`Could not verify your session: ${authError.message}`);
  }
  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await measureServerOperation(
    "authenticated-layout",
    "profile.load_current",
    "sequential",
    () => supabase
      .from("profiles")
      .select("id, username, full_name, institution_name, course, avatar_url, is_public")
      .eq("id", user.id)
      .maybeSingle(),
    (result) => Boolean(result.error),
  );
  if (profileError) throw new Error(`Could not load your profile: ${profileError.message}`);
  if (!profile) redirect("/onboarding");

  return { supabase, user, profile };
});
