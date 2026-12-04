import { NextResponse, type NextRequest } from "next/server";

import { isAuthorized } from "@/lib/auth";

// The dashboard page itself holds no data (it shows its own sign-in form); all ADO data comes from these API routes.
export async function proxy(request: NextRequest) {
  if (await isAuthorized(request)) return NextResponse.next();
  return NextResponse.json({ error: "Sign in required." }, { status: 401 });
}

export const config = {
  matcher: ["/api/((?!login|logout).*)"],
};
