import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { MigrationNotice } from "@/app/components/migration-notice";
import { OptimisticActionButton } from "@/app/components/optimistic-action-button";
import { OpportunityTrackingForm } from "@/app/components/opportunity-tracking-form";
import { saveOpportunity } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface OpportunityDetailProps {
  params: Promise<{ id: string }>;
}

export default async function OpportunityDetailPage({ params }: OpportunityDetailProps) {
  const { id } = await params;
  const { supabase, user, profile } = await getAuthenticatedAppContext();
  const { data: opportunity, error } = await supabase
    .from("opportunities")
    .select("id, title, organization, description, category, eligibility, required_skills, location, remote_status, application_url, deadline_at, approval_status")
    .eq("id", id)
    .maybeSingle();
  if (isMigrationMissing(error)) {
    return (
      <AppShell profile={profile} active="opportunities">
        <MigrationNotice migration="20261202170000_student_ecosystem.sql" moduleName="Opportunities" />
      </AppShell>
    );
  }
  if (error) throw new Error(`Could not load opportunity: ${error.message}`);
  if (!opportunity || opportunity.approval_status !== "approved") redirect("/opportunities");

  const { data: tracking } = await supabase
    .from("application_tracking")
    .select("status")
    .eq("opportunity_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: saved } = await supabase
    .from("saved_opportunities")
    .select("opportunity_id")
    .eq("opportunity_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <AppShell profile={profile} active="opportunities" context={
      <div className="context-note">
        <p className="eyebrow">APPLICATION</p>
        <h2>{tracking?.status ?? "Not tracked yet"}</h2>
        {opportunity.deadline_at && <p>Deadline · {new Date(opportunity.deadline_at).toLocaleDateString()}</p>}
      </div>
    }>
      <article className="opportunity-detail">
        <Link className="back-link" href="/opportunities"><ArrowLeft size={15} /> Opportunity board</Link>
        <p className="eyebrow">{opportunity.category.replace("_", " ")} · {opportunity.organization}</p>
        <h1>{opportunity.title}</h1>
        <p className="opportunity-summary">{opportunity.description}</p>
        <dl className="opportunity-facts">
          <div><dt>Location</dt><dd>{opportunity.location || "Not specified"}</dd></div>
          <div><dt>Remote status</dt><dd>{opportunity.remote_status}</dd></div>
          <div><dt>Eligibility</dt><dd>{opportunity.eligibility || "See organization requirements"}</dd></div>
          <div><dt>Deadline</dt><dd>{opportunity.deadline_at ? new Date(opportunity.deadline_at).toLocaleDateString() : "Rolling"}</dd></div>
        </dl>
        {opportunity.required_skills.length > 0 && (
          <p className="question-tags">{opportunity.required_skills.map((skill) => `#${skill}`).join(" ")}</p>
        )}
        <div className="opportunity-detail-actions">
          {opportunity.application_url && (
            <a className="button button-signal" href={opportunity.application_url} target="_blank" rel="noreferrer">
              Apply externally <ArrowUpRight size={15} />
            </a>
          )}
          <OptimisticActionButton
            action={saveOpportunity}
            fields={{ opportunityId: opportunity.id }}
            initialActive={Boolean(saved)}
            className="button button-secondary"
            label="Save opportunity"
            pendingLabel="Saving…"
            completedLabel="Saved"
          />
        </div>
        <OpportunityTrackingForm
          opportunityId={opportunity.id}
          initialStatus={tracking?.status ?? "interested"}
        />
      </article>
    </AppShell>
  );
}
