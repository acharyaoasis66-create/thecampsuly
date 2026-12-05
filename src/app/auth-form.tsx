"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { signIn, signUp, type FormState } from "./actions";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const action = mode === "login" ? signIn : signUp;
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link className="wordmark auth-wordmark" href="/">
          campusly<span>.</span><span className="auth-orbit" aria-hidden="true"><i /><i /><b>c</b></span>
        </Link>
        <Link className="auth-back" href="/"><ArrowLeft size={15} /> Back to Campusly</Link>
      </header>
      <section className="auth-panel">
        <p className="eyebrow"><span className="eyebrow-mark" /> {mode === "login" ? "Welcome back" : "Your next chapter starts here"}</p>
        <h1>{mode === "login" ? <>Good to<br /><em>see you.</em></> : <>Come on<br /><em>in.</em></>}</h1>
        <p className="auth-intro">{mode === "login" ? "Pick up where your people left off." : "One account. A whole student world."}</p>
        <form action={formAction} className="auth-form">
          {mode === "signup" && (
            <label>
              What should people call you?
              <input name="name" autoComplete="name" required maxLength={80} placeholder="How should we call you?" />
              <small>This is the name students will see on your profile. You can change it later.</small>
            </label>
          )}
          <label>
            Email address {mode === "signup" && <small>Used to sign in and confirm your account.</small>}
            <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
          </label>
          <label>
            Password
            <span className="auth-password-control">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={8}
                required
                placeholder={mode === "login" ? "Your password" : "At least 8 characters"}
                aria-describedby={mode === "signup" ? "password-help" : undefined}
              />
              <button
                className="password-visibility"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
            {mode === "signup" && <small id="password-help">Use at least 8 characters. Choose one you don’t use on other sites.</small>}
          </label>
          {mode === "login" ? (
            <div className="form-aside"><span>New here?</span><Link href="/signup">Create an account</Link></div>
          ) : (
            <div className="form-aside"><span>Already on Campusly?</span><Link href="/login">Log in</Link></div>
          )}
          {state.error && <p className="form-message form-error" role="alert">{state.error}</p>}
          {state.message && <p className="form-message form-success" role="status">{state.message}</p>}
          <button className="button button-signal auth-submit" type="submit" disabled={pending}>
            {pending ? "One moment…" : mode === "login" ? "Log in" : "Create your account"} <ArrowUpRight size={16} />
          </button>
        </form>
        {mode === "signup" && <p className="auth-legal">By joining, you agree to treat this community with care. Student verification and privacy controls are part of the next setup step.</p>}
        {mode === "login" && <p className="auth-legal"><Link href="/forgot-password">Forgot your password?</Link> We’ll send a secure reset link to your email.</p>}
      </section>
    </main>
  );
}
