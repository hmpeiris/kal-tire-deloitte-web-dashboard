import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkPassword, createSession, isAuthorized, sessionCookieOptions, verifySession } from "./auth";

afterEach(() => vi.unstubAllEnvs());

beforeEach(() => {
  process.env.DASHBOARD_PASSWORD = "correct horse";
  process.env.AUTH_SECRET = "x".repeat(32);
});

describe("auth", () => {
  it("checks the shared password", async () => {
    expect(await checkPassword("correct horse")).toBe(true);
    expect(await checkPassword("wrong")).toBe(false);
  });

  it("accepts valid sessions and rejects tampered, expired or rotated ones", async () => {
    const token = await createSession();
    expect(await verifySession(token)).toBe(true);
    expect(await verifySession(token.replace(/^\d+/, "9999999999"))).toBe(false);
    expect(await verifySession(token, Date.now() + 8 * 24 * 3600 * 1000)).toBe(false);
    process.env.DASHBOARD_PASSWORD = "new password";
    expect(await verifySession(token)).toBe(false);
  });

  it("fails closed when not configured", async () => {
    process.env.AUTH_SECRET = "short";
    expect(await checkPassword("correct horse")).toBe(false);
  });

  it("accepts the session from the cookie or a bearer header", async () => {
    const token = await createSession();
    const request = (cookie?: string, authorization?: string) => ({
      cookies: { get: () => (cookie ? { value: cookie } : undefined) },
      headers: new Headers(authorization ? { authorization } : {}),
    });
    expect(await isAuthorized(request(token))).toBe(true);
    expect(await isAuthorized(request(undefined, `Bearer ${token}`))).toBe(true);
    expect(await isAuthorized(request(undefined, `Bearer ${token}x`))).toBe(false);
    expect(await isAuthorized(request())).toBe(false);
  });

  it("uses cross-site, partitioned cookies in production so the ADO iframe can stay signed in", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, secure: true, sameSite: "none", partitioned: true });
    expect(sessionCookieOptions(0).maxAge).toBe(0);
  });
});
