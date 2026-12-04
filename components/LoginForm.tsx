"use client";

import { useState, type FormEvent } from "react";

import { signIn } from "@/lib/client";

/** Signs in with fetch instead of a form post, so it also works in sandboxed iframes without `allow-forms`. */
export default function LoginForm({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await signIn(password);
      onSignedIn();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kaltire-x-deloitte.png" alt="Kal Tire x Deloitte" className="logo" />
        <h1>Sprint development dashboard</h1>
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <label className="field">
          <span className="field-label">Access password</span>
          <input
            className="input" type="password" autoComplete="current-password" autoFocus value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } }}
          />
        </label>
        <button type="button" className="button" disabled={!password || busy} onClick={() => void submit()}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
