import { authConfigured, safeNext } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  password: "Incorrect password.",
  config: "Sign-in is not configured. Set DASHBOARD_PASSWORD and AUTH_SECRET (32+ characters) on the server.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const configured = authConfigured();
  return (
    <main className="login">
      <form method="post" action="/api/login" className="login-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kaltire-x-deloitte.png" alt="Kal Tire x Deloitte" className="logo" />
        <h1>Sprint development dashboard</h1>
        {(error || !configured) && <div className="notice notice-error">{error ?? ERRORS.config}</div>}
        <input type="hidden" name="next" value={safeNext(params.next)} />
        <label className="field">
          <span className="field-label">Access password</span>
          <input className="input" type="password" name="password" autoComplete="current-password" required autoFocus />
        </label>
        <button type="submit" className="button" disabled={!configured}>Sign in</button>
      </form>
    </main>
  );
}
