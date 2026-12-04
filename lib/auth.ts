export const SESSION_COOKIE = "dashboard_session";
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

const encoder = new TextEncoder();

function settings(): { password: string; secret: string } | null {
  const password = process.env.DASHBOARD_PASSWORD ?? "";
  const secret = process.env.AUTH_SECRET ?? "";
  return password && secret.length >= 32 ? { password, secret } : null;
}

export function authConfigured(): boolean {
  return settings() !== null;
}

async function sign(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message)));
  return btoa(String.fromCharCode(...signature)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// The password is part of the signing key, so changing DASHBOARD_PASSWORD signs everyone out.
const sessionKey = ({ password, secret }: { password: string; secret: string }) => `${secret}\n${password}`;

export async function checkPassword(input: string): Promise<boolean> {
  const config = settings();
  if (!config) return false;
  // Compare fixed-length HMACs so the comparison time does not depend on the password.
  return equal(await sign(config.secret, input), await sign(config.secret, config.password));
}

export async function createSession(now = Date.now()): Promise<string> {
  const config = settings();
  if (!config) throw new Error("Authentication is not configured.");
  const expires = String(Math.floor(now / 1000) + SESSION_MAX_AGE);
  return `${expires}.${await sign(sessionKey(config), expires)}`;
}

export async function verifySession(token: string | undefined, now = Date.now()): Promise<boolean> {
  const config = settings();
  if (!config || !token) return false;
  const [expires, signature] = token.split(".");
  if (!/^\d+$/.test(expires ?? "") || Number(expires) * 1000 <= now || !signature) return false;
  return equal(signature, await sign(sessionKey(config), expires));
}

/**
 * In production the cookie must work inside a cross-site iframe (ADO dashboard widget), which needs
 * SameSite=None + Secure. Partitioned (CHIPS) keeps it accepted by browsers that block third-party cookies;
 * the cookie is then only valid within that embedding site, which is fine for this use.
 */
export function sessionCookieOptions(maxAge = SESSION_MAX_AGE) {
  const production = process.env.NODE_ENV === "production";
  return {
    httpOnly: true, path: "/", maxAge,
    ...(production ? { secure: true, sameSite: "none" as const, partitioned: true } : { sameSite: "lax" as const }),
  };
}

/**
 * A request is signed in if it carries a valid session in the cookie or in an `Authorization: Bearer` header.
 * The header is used inside sandboxed iframes (e.g. the ADO dashboard widget), where cookies may be blocked.
 */
export async function isAuthorized(request: { cookies: { get(name: string): { value: string } | undefined }; headers: Headers }) {
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return (await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) || (await verifySession(bearer));
}
