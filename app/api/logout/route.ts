import { NextResponse } from "next/server";

import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = new NextResponse(null, { status: 303, headers: { Location: "/login" } });
  // Clear with the same attributes it was set with, otherwise a partitioned cookie is not removed.
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
