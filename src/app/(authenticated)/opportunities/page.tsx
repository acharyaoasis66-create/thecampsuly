import Link from "next/link";
import { ArrowUpRight, BriefcaseBusiness, Search } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { ActionSubmitButton } from "@/app/components/action-submit-button";
import { OptimisticActionButton } from "@/app/components/optimistic-action-button";
import { MigrationNotice } from "@/app/components/migration-notice";
import { RouteContentMarker } from "@/app/components/route-content-marker";
import { submitOpportunity, submitPublisherRequest, saveOpportunity } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface OpportunitiesPageProps {
  searchParams: Promise<{ q?: string; category?: string }>;
}

export default async function OpportunitiesPage({ searchParams }: OpportunitiesPageProps) {
  const params = await searchParams;
  const { supabase, user, profile } = await getAuthenticatedAppContext();

  const query = (params.q ?? "").trim().slice(0, 100);
  const category = (params.category ?? "").trim().slice(0, 40);
  let opportunityQuery = supabase
    .from("opportunities")
    .select("id, title, organization, description, category, eligibility, required_skills, location, remote_status, application_url, deadline_at, approval_status")
    .eq("approval_status", "approved")
    .order("deadline_at", { ascending: true, nullsFirst: false })
    .limit(50);
  if (category) opportunityQuery = opportunityQuery.eq("category", category);
  if (query) opportunityQuery = opportunityQuery.ilike("title", `%${query}%`);
  const [opportunityResult, savedResult, publisherResult] = await Promise.all([
    opportunityQuery,
    supabase.from("saved_opportunities").select("opportunity_id").eq("user_id", user.id),
    supabase
      .from("opportunity_publishers")
      .select("organization_name, verification_status")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  if (isMigrationMissing(opportunityResult.error)) {
    return (
      <AppShell profile={profile} active="opportunities">
        <MigrationNotice migration="20261202170000_student_ecosystem.sql" moduleName="Opportunities" />
      </AppShell>
    );
  }
  if (opportunityResult.error) throw new Error(`Could not load opportunities: ${opportunityResult.error.message}`);
  if (savedResult.error) throw new Error(`Could not load saved opportunities: ${savedResult.error.message}`);
  if (publisherResult.error) throw new Error(`Could not load publisher status: ${publisherResult.error.message}`);

  const savedIds = new Set(savedResult.data.map((item) => item.opportunity_id));
  const publisher = publisherResult.data;

  const categories = ["internship", "hackathon", "scholarship", "research", "competition", "fellowship", "workshop", "campus_event", "open_source", "entry_level_job"];
  const context = (
    <div className="context-note">
      <p className="eyebrow">OPPORTUNITY BOARD</p>
      <h2>Applications, kept clear</h2>
      <p>Listings are visible only after moderator approval. Publisher credentials are distinct from personal accounts.</p>
    </div>
  );

  return (
    <AppShell profile={profile} active="opportunities" context={context}>
      <RouteContentMarker route="opportunities" feature="approved-listings" />
      <RouteContentMarker route="opportunities" feature="approved-listings" stage="primary-complete" />
      <header className="ecosystem-header opportunities-hub-header">
        <p className="eyebrow"><span className="eyebrow-mark" /> STUDENT OPPORTUNITIES</p>
        <h1>Opportunity board</h1>
        <p className="ecosystem-intro">Find a next step that fits your curiosity.</p>
        <form className="ecosystem-search" action="/opportunities" role="search">
          <Search size={18} />
          <label className="visually-hidden" htmlFor="opportunity-search">Search opportunities</label>
          <input id="opportunity-search" name="q" defaultValue={query} placeholder="Internships, research, scholarships…" />
          <button type="submit">Search</button>
        </form>
      </header>

      <nav className="ecosystem-filters" aria-label="Opportunity categories">
        <Link className={!category ? "is-selected" : ""} href="/opportunities">All</Link>
        {categories.map((item) => (
          <Link className={category === item ? "is-selected" : ""} href={`/opportunities?category=${encodeURIComponent(item)}`} key={item}>
            {item.replace("_", " ")}
          </Link>
        ))}
      </nav>

      <section className="ecosystem-section">
        <div className="ecosystem-section-heading"><h2>Approved listings</h2><span>{opportunityResult.data.length}</span></div>
        {opportunityResult.data.length === 0 ? (
          <div className="ecosystem-empty">
            <BriefcaseBusiness size={24} />
            <h3>No approved opportunities</h3>
            <p>Listings appear here after a verified organization submits and moderates them.</p>
          </div>
        ) : (
          <div className="ecosystem-list">
            {opportunityResult.data.map((opportunity) => (
              <article className="ecosystem-list-item opportunity-item" key={opportunity.id}>
                <div>
                  <p className="eyebrow">{opportunity.category.replace("_", " ")} · {opportunity.organization}</p>
                  <Link href={`/opportunities/${opportunity.id}`}><h3>{opportunity.title}</h3></Link>
                  <p>{opportunity.description}</p>
                  <small>
                    {opportunity.location || (opportunity.remote_status === "remote" ? "Remote" : "Location not specified")}
                    {opportunity.deadline_at ? ` · Deadline ${new Date(opportunity.deadline_at).toLocaleDateString()}` : " · Rolling"}
                  </small>
                </div>
                <div className="ecosystem-actions">
                  <OptimisticActionButton
                    action={saveOpportunity}
                    fields={{ opportunityId: opportunity.id }}
                    initialActive={savedIds.has(opportunity.id)}
                    className="button button-secondary"
                    label="Save"
                    pendingLabel="Saving…"
                    completedLabel="Saved"
                  />
                  <Link className="icon-link" href={`/opportunities/${opportunity.id}`} aria-label={`Open ${opportunity.title}`}><ArrowUpRight size={16} /></Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <details className="ecosystem-create">
        <summary><BriefcaseBusiness size={16} /> Organization publishing</summary>
        {publisher ? (
          <div className="publisher-status">
            <strong>{publisher.organization_name}</strong>
            <p>Verification status: <span className="status-label">{publisher.verification_status}</span></p>
          </div>
        ) : (
          <form className="ecosystem-form" action={submitPublisherRequest}>
            <label className="ecosystem-form-wide">Organization name<input name="organizationName" required maxLength={120} /></label>
            <ActionSubmitButton className="button button-dark ecosystem-form-wide" pendingLabel="Requesting…">
              Request publisher access
            </ActionSubmitButton>
          </form>
        )}
        {publisher?.verification_status === "verified" && (
          <form className="ecosystem-form publisher-form" action={submitOpportunity}>
            <label>Title<input name="title" required maxLength={180} /></label>
            <label>Organization<input name="organization" required maxLength={120} defaultValue={publisher.organization_name} /></label>
            <label>Category<select name="category">{categories.map((item) => <option value={item} key={item}>{item.replace("_", " ")}</option>)}</select></label>
            <label>Remote status<select name="remoteStatus"><option value="unspecified">Unspecified</option><option value="onsite">On-site</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option></select></label>
            <label>Location<input name="location" maxLength={120} /></label>
            <label>Deadline<input name="deadline" type="date" /></label>
            <label className="ecosystem-form-wide">Description<textarea name="description" required maxLength={6000} /></label>
            <label className="ecosystem-form-wide">Eligibility<textarea name="eligibility" maxLength={1000} /></label>
            <label className="ecosystem-form-wide">Application link<input name="applicationUrl" type="url" placeholder="https://" /></label>
            <ActionSubmitButton className="button button-dark ecosystem-form-wide" pendingLabel="Submitting…">
              Submit for approval
            </ActionSubmitButton>
          </form>
        )}
      </details>
    </AppShell>
  );
}
