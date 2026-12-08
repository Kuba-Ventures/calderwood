// Admin password lock for /admin. Pure Node crypto, no Next imports, so it can
// be unit tested.
//
// The cookie value is "<expiry>.<hmac>", where hmac = HMAC-SHA256 keyed by
// ADMIN_PASSWORD over a fixed string plus the expiry. Changing ADMIN_PASSWORD
// invalidates every existing session, and the expiry is checked on the server
// (not only by the browser's Max-Age), so an old cookie stops working after
// SESSION_TTL_SECONDS even if someone copies it.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE_NAME = "nfs_admin";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
/** The cookie is set once per path so it only travels to admin URLs. */
export const ADMIN_COOKIE_PATHS = ["/admin", "/api/admin"] as const;
/** Pause before answering a wrong password, to slow down guessing. */
export const FAILED_LOGIN_DELAY_MS = 1500;

const SESSION_PURPOSE = "calderwood-admin-session-v1";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Constant-time password check. Both sides are hashed first so the compare
 * always runs over 32 bytes, whatever the lengths. An unset or empty expected
 * password never matches.
 */
export function passwordMatches(input: string, expected: string | undefined): boolean {
  if (!expected) return false;
  return timingSafeEqual(sha256(input), sha256(expected));
}

function mac(password: string, expiresAt: number): string {
  return createHmac("sha256", password)
    .update(`${SESSION_PURPOSE}:${expiresAt}`)
    .digest("base64url");
}

/** Mint a session value that expires SESSION_TTL_SECONDS after nowMs. */
export function signSession(password: string, nowMs: number = Date.now()): string {
  const expiresAt = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  return `${expiresAt}.${mac(password, expiresAt)}`;
}

/** True only for an unexpired value signed with the current password. */
export function verifySession(
  value: string | undefined | null,
  password: string | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!value || !password) return false;
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const expPart = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  if (!/^\d+$/.test(expPart)) return false;
  const expiresAt = Number(expPart);
  if (!Number.isSafeInteger(expiresAt)) return false;
  if (expiresAt * 1000 <= nowMs) return false;
  // Refuse values minted further ahead than one TTL (not made by us).
  if (expiresAt - Math.floor(nowMs / 1000) > SESSION_TTL_SECONDS + 60) return false;
  return timingSafeEqual(sha256(sig), sha256(mac(password, expiresAt)));
}

/**
 * Set-Cookie header values for a session (one per admin path). httpOnly,
 * Secure and SameSite=Lax. Pass maxAge 0 with an empty value to clear.
 */
export function sessionCookieHeaders(value: string, maxAgeSeconds: number): string[] {
  return ADMIN_COOKIE_PATHS.map(
    (path) =>
      `${ADMIN_COOKIE_NAME}=${value}; Path=${path}; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`,
  );
}

export function clearSessionCookieHeaders(): string[] {
  return sessionCookieHeaders("", 0);
}
