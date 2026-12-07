import Link from "next/link";
import { ArrowUpRight, BookOpen, Search, UsersRound } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { ActionSubmitButton } from "@/app/components/action-submit-button";
import { OptimisticActionButton } from "@/app/components/optimistic-action-button";
import { MigrationNotice } from "@/app/components/migration-notice";
import { RouteContentMarker } from "@/app/components/route-content-marker";
import {
  submitAcademicQuestion,
  bookmarkStudyResource,
  submitStudyResource,
  submitStudyRoom,
  joinStudyRoom,
  inviteStudyRoom,
  respondToStudyRoomInvitation,
} from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface StudyPageProps {
  searchParams: Promise<{ view?: string; q?: string; subject?: string; error?: string }>;
}

export default async function StudyPage({ searchParams }: StudyPageProps) {
  const params = await searchParams;
  const { supabase, user, profile } = await getAuthenticatedAppContext();

  const view = ["questions", "resources", "rooms"].includes(params.view ?? "") ? params.view ?? "questions" : "questions";
  const query = (params.q ?? "").trim().slice(0, 100);
  const subject = (params.subject ?? "").trim().slice(0, 80);

  let questionsQuery = supabase
    .from("academic_questions")
    .select("id, title, subject, tags, status, answer_count, created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (subject) questionsQuery = questionsQuery.eq("subject", subject);
  if (query) questionsQuery = questionsQuery.ilike("title", `%${query}%`);

  let resourcesQuery = supabase
    .from("study_resources")
    .select("id, title, description, subject, resource_type, external_url, attribution, created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (subject) resourcesQuery = resourcesQuery.eq("subject", subject);
  if (query) resourcesQuery = resourcesQuery.ilike("title", `%${query}%`);

  let roomsQuery = supabase
    .from("study_rooms")
    .select("id, host_id, title, subject, description, objective, visibility, status, scheduled_at")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(30);
  if (subject) roomsQuery = roomsQuery.eq("subject", subject);
  if (query) roomsQuery = roomsQuery.ilike("title", `%${query}%`);

  const [questionsResult, resourcesResult, roomsResult, invitationsResult, bookmarksResult] = await Promise.all([
    view === "questions" ? questionsQuery : Promise.resolve(null),
    view === "resources" ? resourcesQuery : Promise.resolve(null),
    view === "rooms" ? roomsQuery : Promise.resolve(null),
    view === "rooms"
      ? supabase.from("study_room_invitations")
        .select("room_id, status, invited_by")
        .eq("user_id", user.id)
        .eq("status", "pending")
      : Promise.resolve(null),
    view === "resources"
      ? supabase.from("study_resource_bookmarks").select("resource_id").eq("user_id", user.id)
      : Promise.resolve(null),
  ]);
  const migrationError = [
    questionsResult?.error,
    resourcesResult?.error,
    roomsResult?.error,
    invitationsResult?.error,
    bookmarksResult?.error,
  ].find((error) => error && isMigrationMissing(error));
  if (migrationError) {
    return (
      <AppShell profile={profile} active="study">
        <MigrationNotice migration="20261202170000_student_ecosystem.sql" moduleName="Study" />
      </AppShell>
    );
  }
  if (questionsResult?.error) throw new Error(`Could not load questions: ${questionsResult.error.message}`);
  if (resourcesResult?.error) throw new Error(`Could not load resources: ${resourcesResult.error.message}`);
  if (roomsResult?.error) throw new Error(`Could not load study rooms: ${roomsResult.error.message}`);
  if (invitationsResult?.error) throw new Error(`Could not load room invitations: ${invitationsResult.error.message}`);
  if (bookmarksResult?.error) throw new Error(`Could not load study bookmarks: ${bookmarksResult.error.message}`);

  const invitationRows = invitationsResult?.data ?? [];
  const invitationRoomIds = invitationRows.map((invitation) => invitation.room_id);
  const inviterIds = [...new Set(invitationRows.map((invitation) => invitation.invited_by))];
  const [invitedRoomsResult, invitersResult] = await Promise.all([
    invitationRoomIds.length
      ? supabase.from("study_rooms").select("id, title, subject").in("id", invitationRoomIds)
      : Promise.resolve({ data: [], error: null }),
    inviterIds.length
      ? supabase.from("profiles").select("id, username").in("id", inviterIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (invitedRoomsResult.error) throw new Error(`Could not load invited rooms: ${invitedRoomsResult.error.message}`);
  if (invitersResult.error) throw new Error(`Could not load room inviters: ${invitersResult.error.message}`);
  const inviterById = new Map((invitersResult.data ?? []).map((inviter) => [inviter.id, inviter.username]));
  const invitedRoomById = new Map((invitedRoomsResult.data ?? []).map((room) => [room.id, room]));

  const questions = questionsResult?.data ?? [];
  const resources = resourcesResult?.data ?? [];
  const rooms = roomsResult?.data ?? [];
  const bookmarkedIds = new Set((bookmarksResult?.data ?? []).map((bookmark) => bookmark.resource_id));

  const context = (
    <div className="context-note">
      <p className="eyebrow">ACADEMIC DESK</p>
      <h2>Learn in public</h2>
      <p>Ask useful questions, share attributed resources and join a focused room.</p>
    </div>
  );

  return (
    <AppShell profile={profile} active="study" context={context}>
      <RouteContentMarker route="study" feature={`study-${view}`} />
      <RouteContentMarker route="study" feature={`study-${view}`} stage="primary-complete" />
      <header className="ecosystem-header study-hub-header">
        <p className="eyebrow"><span className="eyebrow-mark" /> ACADEMIC COLLABORATION</p>
        <h1>Study</h1>
        <p className="ecosystem-intro">Ask freely, share what works and get unstuck together.</p>
        <form className="ecosystem-search" action="/study" role="search">
          <input type="hidden" name="view" value={view} />
          <Search size={18} />
          <label className="visually-hidden" htmlFor="study-search">Search study content</label>
          <input id="study-search" name="q" defaultValue={query} placeholder="Search subjects, questions, resources…" />
          <button type="submit">Search</button>
        </form>
      </header>
      {params.error && <p className="form-message form-error ecosystem-message" role="alert">{params.error}</p>}
      <nav className="ecosystem-tabs" aria-label="Study sections">
        <Link className={view === "questions" ? "is-selected" : ""} href="/study?view=questions">Q&amp;A</Link>
        <Link className={view === "resources" ? "is-selected" : ""} href="/study?view=resources">Resources</Link>
        <Link className={view === "rooms" ? "is-selected" : ""} href="/study?view=rooms">Study rooms</Link>
      </nav>

      {view === "questions" && (
        <section className="ecosystem-section">
          <details className="ecosystem-create" open>
            <summary><BookOpen size={16} /> Ask a question</summary>
            <form className="ecosystem-form" action={submitAcademicQuestion}>
              <label className="ecosystem-form-wide">Question<input name="title" required maxLength={180} placeholder="What is unclear?" /></label>
              <label className="ecosystem-form-wide">Details<textarea name="body" required maxLength={6000} /></label>
              <label>Subject<input name="subject" required maxLength={80} placeholder="Calculus" /></label>
              <label>Tags<input name="tags" maxLength={300} placeholder="integrals, exam" /></label>
              <ActionSubmitButton className="button button-dark ecosystem-form-wide" pendingLabel="Publishing…">
                Publish question
              </ActionSubmitButton>
            </form>
          </details>
          <div className="ecosystem-section-heading"><h2>Academic questions</h2><span>{questions.length}</span></div>
          {questions.length === 0 ? (
            <p className="ecosystem-empty">No questions match this view yet.</p>
          ) : (
            <div className="ecosystem-list">
              {questions.map((question) => (
                <article className="ecosystem-list-item" key={question.id}>
                  <div>
                    <p className="eyebrow">{question.subject} · {question.status}</p>
                    <Link href={`/study/questions/${question.id}`}><h3>{question.title}</h3></Link>
                    <small>{question.answer_count} answers · {question.tags.join(" · ")}</small>
                  </div>
                  <Link className="icon-link" href={`/study/questions/${question.id}`} aria-label={`Open ${question.title}`}><ArrowUpRight size={16} /></Link>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {view === "resources" && (
        <section className="ecosystem-section">
          <details className="ecosystem-create">
            <summary><BookOpen size={16} /> Share a resource</summary>
            <form className="ecosystem-form" action={submitStudyResource}>
              <label>Title<input name="title" required maxLength={180} /></label>
              <label>Subject<input name="subject" required maxLength={80} /></label>
              <label>Type<select name="resourceType"><option value="notes">Notes</option><option value="pdf">PDF</option><option value="study_guide">Study guide</option><option value="previous_year">Previous year</option><option value="link">Useful link</option><option value="documentation">Documentation</option></select></label>
              <label>Resource link<input name="externalUrl" type="url" required placeholder="https://" /></label>
              <label className="ecosystem-form-wide">Description<textarea name="description" maxLength={2000} /></label>
              <label className="ecosystem-form-wide">Attribution<input name="attribution" maxLength={300} placeholder="Author, institution or source" /></label>
              <ActionSubmitButton className="button button-dark ecosystem-form-wide" pendingLabel="Sharing…">
                Share resource
              </ActionSubmitButton>
            </form>
          </details>
          <div className="ecosystem-section-heading"><h2>Study resources</h2><span>{resources.length}</span></div>
          {resources.length === 0 ? (
            <p className="ecosystem-empty">No resources match this view yet. Share an attributed public resource or link.</p>
          ) : (
            <div className="ecosystem-list">
              {resources.map((resource) => (
                <article className="ecosystem-list-item" key={resource.id}>
                  <div>
                    <p className="eyebrow">{resource.subject} · {resource.resource_type.replace("_", " ")}</p>
                    <h3>{resource.title}</h3>
                    <p>{resource.description || "No description."}</p>
                    {resource.attribution && <small>Source: {resource.attribution}</small>}
                  </div>
                  <div className="ecosystem-actions">
                    {resource.external_url && <a className="icon-link" href={resource.external_url} target="_blank" rel="noreferrer" aria-label="Open resource"><ArrowUpRight size={16} /></a>}
                    <OptimisticActionButton
                      action={bookmarkStudyResource}
                      fields={{ resourceId: resource.id }}
                      initialActive={bookmarkedIds.has(resource.id)}
                      className="button button-secondary"
                      label="Save"
                      pendingLabel="Saving…"
                      completedLabel="Saved"
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {view === "rooms" && (
        <section className="ecosystem-section">
          <details className="ecosystem-create" open>
            <summary><UsersRound size={16} /> Create a study room</summary>
            <form className="ecosystem-form" action={submitStudyRoom}>
              <label>Room name<input name="title" required maxLength={100} /></label>
              <label>Subject<input name="subject" required maxLength={80} /></label>
              <label>Visibility<select name="visibility"><option value="public">Public</option><option value="private">Private</option></select></label>
              <label>Objective<input name="objective" maxLength={300} /></label>
              <label className="ecosystem-form-wide">Description<textarea name="description" maxLength={600} /></label>
              <ActionSubmitButton className="button button-dark ecosystem-form-wide" pendingLabel="Creating…">
                Create room
              </ActionSubmitButton>
            </form>
          </details>
          {invitationRows.length > 0 && (
            <section className="room-invitations">
              <div className="ecosystem-section-heading"><h2>Invitations</h2><span>{invitationRows.length}</span></div>
              {invitationRows.map((invitation) => {
                const room = invitedRoomById.get(invitation.room_id);
                if (!room) return null;
                return (
                  <article className="community-member-row" key={invitation.room_id}>
                    <span>{room.title} <small>{room.subject} · invited by @{inviterById.get(invitation.invited_by) ?? "student"}</small></span>
                    <form action={respondToStudyRoomInvitation}>
                      <input type="hidden" name="roomId" value={invitation.room_id} />
                      <input type="hidden" name="decision" value="accept" />
                      <ActionSubmitButton className="button button-secondary" pendingLabel="Accepting…">
                        Accept
                      </ActionSubmitButton>
                    </form>
                    <form action={respondToStudyRoomInvitation}>
                      <input type="hidden" name="roomId" value={invitation.room_id} />
                      <input type="hidden" name="decision" value="decline" />
                      <ActionSubmitButton className="quiet-button" pendingLabel="Declining…">
                        Decline
                      </ActionSubmitButton>
                    </form>
                  </article>
                );
              })}
            </section>
          )}
          <div className="ecosystem-section-heading"><h2>Open rooms</h2><span>{rooms.length}</span></div>
          {rooms.length === 0 ? (
            <p className="ecosystem-empty">No open rooms match this view yet.</p>
          ) : (
            <div className="ecosystem-list">
              {rooms.map((room) => (
                <article className="ecosystem-list-item" key={room.id}>
                  <div>
                    <p className="eyebrow">{room.subject} · {room.visibility}</p>
                    <h3>{room.title}</h3>
                    <p>{room.description || room.objective || "Open study session."}</p>
                  </div>
                  {room.host_id === user.id ? (
                    <form className="room-invite-inline" action={inviteStudyRoom}>
                      <input type="hidden" name="roomId" value={room.id} />
                      <label className="visually-hidden" htmlFor={`invite-room-${room.id}`}>Invite a student by username</label>
                      <input id={`invite-room-${room.id}`} name="username" required placeholder="@username" />
                      <ActionSubmitButton className="button button-secondary" pendingLabel="Inviting…">
                        Invite
                      </ActionSubmitButton>
                    </form>
                  ) : (
                    <OptimisticActionButton
                      action={joinStudyRoom}
                      fields={{ roomId: room.id }}
                      className="button button-signal"
                      label="Join"
                      pendingLabel="Joining…"
                      completedLabel="Joined"
                    />
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </AppShell>
  );
}
