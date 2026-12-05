"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";

export function PasswordRecoveryForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    try {
      const { error: resetError } = await createClient().auth.resetPasswordForEmail(email, {
        redirectTo: new URL("/reset-password", window.location.origin).toString(),
      });
      if (resetError) throw resetError;
      setMessage("If an account uses that email, a secure reset link is on its way. Check your inbox.");
    } catch (resetError: unknown) {
      setError(resetError instanceof Error ? resetError.message : "Could not request a reset link. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link className="wordmark auth-wordmark" href="/">
          campusly<span>.</span><span className="auth-orbit" aria-hidden="true"><i /><i /><b>c</b></span>
        </Link>
        <Link className="auth-back" href="/login">Back to log in</Link>
      </header>
      <section className="auth-panel">
        <p className="eyebrow"><span className="eyebrow-mark" /> A FRESH START</p>
        <h1>Let’s get<br /><em>you back.</em></h1>
        <p className="auth-intro">We’ll email a secure link to reset your Campusly password.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </label>
          {error && <p className="form-message form-error" role="alert">{error}</p>}
          {message && <p className="form-message form-success" role="status">{message}</p>}
          <button className="button button-signal auth-submit" type="submit" disabled={pending}>
            {pending ? "Sending link…" : "Email me a reset link"} <ArrowUpRight size={16} />
          </button>
        </form>
      </section>
    </main>
  );
}

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      setMessage("Your password has been updated. You can now log in with the new one.");
      setPassword("");
    } catch (updateError: unknown) {
      setError(updateError instanceof Error
        ? `${updateError.message} If the link has expired, request a new one.`
        : "Could not update your password. Request a fresh reset link and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link className="wordmark auth-wordmark" href="/">
          campusly<span>.</span><span className="auth-orbit" aria-hidden="true"><i /><i /><b>c</b></span>
        </Link>
        <Link className="auth-back" href="/login">Back to log in</Link>
      </header>
      <section className="auth-panel">
        <p className="eyebrow"><span className="eyebrow-mark" /> SECURE YOUR ACCOUNT</p>
        <h1>Choose a<br /><em>new password.</em></h1>
        <p className="auth-intro">Use at least 8 characters and choose a password you don’t use elsewhere.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>
            New password
            <span className="auth-password-control">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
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
          </label>
          {error && <p className="form-message form-error" role="alert">{error}</p>}
          {message && <p className="form-message form-success" role="status">{message}</p>}
          <button className="button button-signal auth-submit" type="submit" disabled={pending || Boolean(message)}>
            {pending ? "Updating…" : "Update password"} <ArrowUpRight size={16} />
          </button>
        </form>
      </section>
    </main>
  );
}
