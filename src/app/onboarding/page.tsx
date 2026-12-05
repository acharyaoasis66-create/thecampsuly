import { redirect } from "next/navigation";
import Link from "next/link";
import { saveOnboarding } from "../actions";
import { OnboardingForm } from "./onboarding-form";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export default async function OnboardingPage() {
  if (!isSupabaseConfigured()) redirect("/signup");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error(`Could not verify your session: ${authError.message}`);
  }
  if (!user) redirect("/login");
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("username, full_name, institution_name, course, graduation_year, bio, avatar_url, interests, skills, is_public")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link className="wordmark auth-wordmark" href="/">
          campusly<span>.</span><span className="auth-orbit" aria-hidden="true"><i /><i /><b>c</b></span>
        </Link>
        <span className="step-count">PROFILE SETUP&nbsp; / &nbsp;01</span>
      </header>
      <section className="auth-panel onboarding-panel">
        <p className="eyebrow"><span className="eyebrow-mark" /> {profile ? "Your introduction" : "First, a little about you"}</p>
        <h1>{profile ? <>Keep it<br /><em>current.</em></> : <>Make it<br /><em>yours.</em></>}</h1>
        <p className="auth-intro">{profile ? "Change the details people see on your profile." : "Just the basics. You can fill in the rest whenever you like."}</p>
        <OnboardingForm
          action={saveOnboarding}
          isEditing={Boolean(profile)}
          userId={user.id}
          initialProfile={profile ?? {
            username: "",
            full_name: String(user.user_metadata.full_name ?? ""),
            institution_name: "",
            course: "",
            graduation_year: null,
            bio: "",
            avatar_url: null,
            interests: [],
            skills: [],
            is_public: true,
          }}
        />
      </section>
    </main>
  );
}
