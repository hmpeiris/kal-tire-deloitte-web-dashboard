import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, authConfigured, checkPassword, createSession, safeNext, sessionCookieOptions } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const next = safeNext(form.get("next"));
  // Relative Location headers keep the browser on whatever host it used (custom domain, preview URL, localhost).
  const redirect = (path: string, params: Record<string, string> = {}) => {
    const query = new URLSearchParams(params).toString();
    return new NextResponse(null, { status: 303, headers: { Location: query ? `${path}?${query}` : path } });
  };
  if (!authConfigured()) return redirect("/login", { error: "config" });
  if (!(await checkPassword(String(form.get("password") ?? "")))) {
    // Slow down password guessing.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return redirect("/login", { error: "password", next });
  }
  const response = redirect(next);
  response.cookies.set(SESSION_COOKIE, await createSession(), sessionCookieOptions());
  return response;
}
