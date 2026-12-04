import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkPassword, createSession, safeNext, sessionCookieOptions, verifySession } from "./auth";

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

  it("only allows relative redirects", () => {
    expect(safeNext("/?tab=1")).toBe("/?tab=1");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
  });

  it("uses cross-site, partitioned cookies in production so the ADO iframe can stay signed in", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, secure: true, sameSite: "none", partitioned: true });
    expect(sessionCookieOptions(0).maxAge).toBe(0);
  });
});
