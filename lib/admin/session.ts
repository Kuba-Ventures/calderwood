// Admin password lock for /admin. Pure Node crypto, no Next imports, so it can
// be unit tested.
//
// Sign-in needs an allowed email (ADMIN_ALLOWED_EMAIL_ADDRESSES, comma
// separated) plus the shared ADMIN_PASSWORD. The cookie value is
// "<email b64url>.<expiry>.<hmac>", where hmac = HMAC-SHA256 keyed by
// ADMIN_PASSWORD over a fixed string, the email and the expiry. Changing
// ADMIN_PASSWORD invalidates every existing session, the allowlist is checked
// again on every request (removing an email signs that person out), and the
// expiry is checked on the server (not only by the browser's Max-Age), so an
// old cookie stops working after SESSION_TTL_SECONDS even if someone copies it.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE_NAME = "nfs_admin";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
/** The cookie is set once per path so it only travels to admin URLs. */
export const ADMIN_COOKIE_PATHS = ["/admin", "/api/admin"] as const;
/** Pause before answering a wrong password, to slow down guessing. */
export const FAILED_LOGIN_DELAY_MS = 1500;

const SESSION_PURPOSE = "calderwood-admin-session-v2";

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

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** True when the email is on the comma-separated allowlist. Empty list = nobody. */
export function isAllowedEmail(email: string, allowlist: string | undefined): boolean {
  const wanted = normalizeEmail(email);
  if (!wanted || !wanted.includes("@")) return false;
  return (allowlist ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean)
    .includes(wanted);
}

function b64url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function mac(password: string, email: string, expiresAt: number): string {
  return createHmac("sha256", password)
    .update(`${SESSION_PURPOSE}:${email}:${expiresAt}`)
    .digest("base64url");
}

/** Mint a session for email that expires SESSION_TTL_SECONDS after nowMs. */
export function signSession(password: string, email: string, nowMs: number = Date.now()): string {
  const who = normalizeEmail(email);
  const expiresAt = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  return `${b64url(who)}.${expiresAt}.${mac(password, who, expiresAt)}`;
}

/**
 * The signed-in email for an unexpired value signed with the current password
 * whose email is still on the allowlist, otherwise null.
 */
export function readSession(
  value: string | undefined | null,
  password: string | undefined,
  allowlist: string | undefined,
  nowMs: number = Date.now(),
): string | null {
  if (!value || !password) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [emailPart, expPart, sig] = parts;
  if (!emailPart || !sig || !/^\d+$/.test(expPart)) return null;
  const expiresAt = Number(expPart);
  if (!Number.isSafeInteger(expiresAt)) return null;
  if (expiresAt * 1000 <= nowMs) return null;
  // Refuse values minted further ahead than one TTL (not made by us).
  if (expiresAt - Math.floor(nowMs / 1000) > SESSION_TTL_SECONDS + 60) return null;
  let email: string;
  try {
    email = Buffer.from(emailPart, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (!timingSafeEqual(sha256(sig), sha256(mac(password, email, expiresAt)))) return null;
  if (!isAllowedEmail(email, allowlist)) return null;
  return email;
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
