"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { signIn, signUp, type FormState } from "./actions";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const action = mode === "login" ? signIn : signUp;
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link className="wordmark" href="/">theBOOK<span>.</span></Link>
        <Link className="auth-back" href="/"><ArrowLeft size={15} /> Back to the front page</Link>
      </header>
      <section className="auth-panel">
        <p className="eyebrow"><span className="eyebrow-mark" /> {mode === "login" ? "Welcome back" : "Your next chapter starts here"}</p>
        <h1>{mode === "login" ? <>Good to<br /><em>see you.</em></> : <>Come on<br /><em>in.</em></>}</h1>
        <p className="auth-intro">{mode === "login" ? "Pick up where your people left off." : "One account. A whole student world."}</p>
        <form action={formAction} className="auth-form">
          {mode === "signup" && (
            <label>
              Your name
              <input name="name" autoComplete="name" required maxLength={80} placeholder="How should we call you?" />
            </label>
          )}
          <label>
            Email address
            <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required placeholder="At least 8 characters" />
          </label>
          {mode === "signup" && (
            <label>
              Confirm password
              <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required placeholder="Type it once more" />
            </label>
          )}
          {mode === "login" && <div className="form-aside"><span>New here?</span><Link href="/signup">Create an account</Link></div>}
          {state.error && <p className="form-message form-error" role="alert">{state.error}</p>}
          {state.message && <p className="form-message form-success" role="status">{state.message}</p>}
          <button className="button button-signal auth-submit" type="submit" disabled={pending}>
            {pending ? "One moment…" : mode === "login" ? "Log in" : "Create your account"} <ArrowUpRight size={16} />
          </button>
        </form>
        {mode === "signup" && <p className="auth-legal">By joining, you agree to treat this community with care. Student verification and privacy controls are part of the next setup step.</p>}
        {mode === "login" && <p className="auth-legal">Password recovery will be added in a later phase. You can still sign in with your existing account.</p>}
      </section>
    </main>
  );
}
