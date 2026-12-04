import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, SESSION_MAX_AGE, authConfigured, checkPassword, createSession, sessionCookieOptions } from "@/lib/auth";

export async function POST(request: NextRequest) {
  if (!authConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured. Set DASHBOARD_PASSWORD and AUTH_SECRET (32+ characters) on the server." },
      { status: 503 },
    );
  }
  const body = await request.json().catch(() => ({}));
  if (!(await checkPassword(typeof body?.password === "string" ? body.password : ""))) {
    // Slow down password guessing.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }
  const token = await createSession();
  // The token is returned as well as set as a cookie, for embedded frames where the cookie is blocked.
  const response = NextResponse.json({ token, expiresIn: SESSION_MAX_AGE }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}
