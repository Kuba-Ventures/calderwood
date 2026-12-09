// Server-side checks for the /admin email + password lock. Every /admin page calls
// requireAdminPage() before reading anything. (The admin data is read inside
// the server-rendered page, so there is no separate admin data API route.)
// The pure signing logic lives in lib/admin/session.ts.

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE_NAME, readSession } from "@/lib/admin/session";

export const ADMIN_LOGIN_PATH = "/admin/login";

/** True when the request carries a valid, unexpired admin session cookie. */
export function hasAdminSession(): boolean {
  const value = cookies().get(ADMIN_COOKIE_NAME)?.value;
  return (
    readSession(value, process.env.ADMIN_PASSWORD, process.env.ADMIN_ALLOWED_EMAIL_ADDRESSES) !== null
  );
}

/**
 * For server components: send anyone without a session to the admin login
 * page. Returns the signed-in work email, for display only.
 */
export function requireAdminPage(): string {
  const value = cookies().get(ADMIN_COOKIE_NAME)?.value;
  const email = readSession(value, process.env.ADMIN_PASSWORD, process.env.ADMIN_ALLOWED_EMAIL_ADDRESSES);
  if (email === null) redirect(ADMIN_LOGIN_PATH);
  return email;
}

