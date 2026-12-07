import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { AppShell } from "@/app/components/app-shell";
import { MigrationNotice } from "@/app/components/migration-notice";
import { AcademicAnswerVote } from "@/app/components/academic-answer-vote";
import { submitAcceptAnswer, submitAcademicAnswer } from "@/app/ecosystem-actions";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";
import { isMigrationMissing } from "@/lib/supabase/migration-status";

export interface QuestionDetailProps {
  params: Promise<{ id: string }>;
}

export default async function QuestionDetailPage({ params }: QuestionDetailProps) {
  const { id } = await params;
  const { supabase, user, profile } = await getAuthenticatedAppContext();
  const { data: question, error } = await supabase
    .from("academic_questions")
    .select("id, author_id, title, body, subject, tags, status, accepted_answer_id, answer_count")
    .eq("id", id)
    .maybeSingle();
  if (isMigrationMissing(error)) {
    return (
      <AppShell profile={profile} active="study">
        <MigrationNotice migration="20261202170000_student_ecosystem.sql" moduleName="Study" />
      </AppShell>
    );
  }
  if (error) throw new Error(`Could not load question: ${error.message}`);
  if (!question) redirect("/study");
  const { data: answers } = await supabase
    .from("academic_answers")
    .select("id, author_id, body, vote_count, created_at")
    .eq("question_id", id)
    .order("vote_count", { ascending: false })
    .order("created_at", { ascending: true });
  const authorIds = [...new Set([question.author_id, ...(answers ?? []).map((answer) => answer.author_id)])];
  const answerIds = (answers ?? []).map((answer) => answer.id);
  const [authorsResult, votesResult] = await Promise.all([
    supabase.from("profiles").select("id, username, full_name").in("id", authorIds),
    answerIds.length
      ? supabase.from("academic_answer_votes").select("answer_id").eq("user_id", user.id).in("answer_id", answerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (votesResult.error) throw new Error(`Could not load your answer votes: ${votesResult.error.message}`);
  const authorById = new Map((authorsResult.data ?? []).map((author) => [author.id, author]));
  const votedAnswerIds = new Set((votesResult.data ?? []).map((vote) => vote.answer_id));
  const isAuthor = question.author_id === user.id;

  return (
    <AppShell profile={profile} active="study" context={
      <div className="context-note">
        <p className="eyebrow">{question.subject}</p>
        <h2>{question.answer_count} answers</h2>
        <p>{question.status === "answered" ? "One answer has been accepted." : "This question is still open to useful answers."}</p>
      </div>
    }>
      <article className="question-detail">
        <Link className="back-link" href="/study?view=questions"><ArrowLeft size={15} /> Academic questions</Link>
        <p className="eyebrow">{question.subject} · {question.status}</p>
        <h1>{question.title}</h1>
        <p className="question-body">{question.body}</p>
        {question.tags.length > 0 && <p className="question-tags">{question.tags.map((tag) => `#${tag}`).join(" ")}</p>}
        <small>Asked by @{authorById.get(question.author_id)?.username ?? "student"}</small>
      </article>

      <section className="ecosystem-section">
        <div className="ecosystem-section-heading"><h2>Answers</h2><span>{answers?.length ?? 0}</span></div>
        {(answers ?? []).length === 0 ? (
          <p className="ecosystem-empty">No answers yet. Add a sourced, constructive explanation.</p>
        ) : (
          <div className="answer-list">
            {answers?.map((answer) => (
              <article className={`answer-item${question.accepted_answer_id === answer.id ? " is-accepted" : ""}`} key={answer.id}>
                {question.accepted_answer_id === answer.id && <p className="accepted-label"><Check size={14} /> Accepted answer</p>}
                <p>{answer.body}</p>
                <div className="answer-meta">
                  <small>@{authorById.get(answer.author_id)?.username ?? "student"}</small>
                  <AcademicAnswerVote
                    answerId={answer.id}
                    initialCount={answer.vote_count}
                    initialVoted={votedAnswerIds.has(answer.id)}
                  />
                  {isAuthor && question.accepted_answer_id !== answer.id && (
                    <form action={submitAcceptAnswer}>
                      <input type="hidden" name="questionId" value={question.id} />
                      <input type="hidden" name="answerId" value={answer.id} />
                      <button className="button button-secondary" type="submit">Accept</button>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
        {question.status !== "closed" && (
          <form className="ecosystem-form answer-form" action={submitAcademicAnswer}>
            <input type="hidden" name="questionId" value={question.id} />
            <label className="ecosystem-form-wide">Your answer<textarea name="body" required maxLength={6000} /></label>
            <button className="button button-dark ecosystem-form-wide" type="submit">Publish answer</button>
          </form>
        )}
      </section>
    </AppShell>
  );
}
