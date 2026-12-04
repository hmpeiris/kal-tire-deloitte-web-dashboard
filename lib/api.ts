import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { AdoError } from "./ado";
import { SESSION_COOKIE, verifySession } from "./auth";

/** Re-checks the session (in addition to proxy.ts) and maps ADO errors to safe JSON responses. */
export function protectedRoute(handler: (request: NextRequest) => Promise<unknown>) {
  return async (request: NextRequest) => {
    if (!(await verifySession(request.cookies.get(SESSION_COOKIE)?.value))) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    try {
      return NextResponse.json(await handler(request), { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      if (error instanceof AdoError || error instanceof RangeError) {
        return NextResponse.json({ error: error.message }, { status: error instanceof AdoError ? 502 : 400 });
      }
      console.error(error);
      return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
    }
  };
}
