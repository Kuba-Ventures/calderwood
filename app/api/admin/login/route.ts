// POST /api/admin/login: the /admin email + password lock. The /admin/login
// form posts here. The email must be on ADMIN_ALLOWED_EMAIL_ADDRESSES and the
// password must match ADMIN_PASSWORD (constant time). A failed attempt waits a
// moment and gets one message that does not say which part was wrong. On
// success it sets the httpOnly admin session cookie (scoped to /admin and
// /api/admin, carrying the signed-in email) and sends the browser to /admin.
//
// This is separate from Supabase user auth and does not touch it.

import { NextResponse } from "next/server";
import {
  FAILED_LOGIN_DELAY_MS,
  SESSION_TTL_SECONDS,
  isAllowedEmail,
  passwordMatches,
  sessionCookieHeaders,
  signSession,
} from "@/lib/admin/session";

export const dynamic = "force-dynamic";

function redirectTo(request: Request, path: string): NextResponse {
  const res = NextResponse.redirect(new URL(path, request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function POST(request: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  const allowlist = process.env.ADMIN_ALLOWED_EMAIL_ADDRESSES;
  if (!expected || !allowlist?.trim()) return redirectTo(request, "/admin/login?error=setup");

  let email = "";
  let password = "";
  try {
    const form = await request.formData();
    const emailValue = form.get("email");
    const passwordValue = form.get("password");
    email = typeof emailValue === "string" ? emailValue.slice(0, 320) : "";
    password = typeof passwordValue === "string" ? passwordValue.slice(0, 512) : "";
  } catch {
    email = "";
    password = "";
  }

  // Run both checks every time so timing does not reveal which one failed.
  const emailOk = isAllowedEmail(email, allowlist);
  const passwordOk = passwordMatches(password, expected);
  if (!emailOk || !passwordOk) {
    console.warn(`[admin] failed sign-in for ${JSON.stringify(email.slice(0, 120))}`);
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return redirectTo(request, "/admin/login?error=wrong");
  }

  const res = redirectTo(request, "/admin");
  for (const cookie of sessionCookieHeaders(signSession(expected, email), SESSION_TTL_SECONDS)) {
    res.headers.append("Set-Cookie", cookie);
  }
  return res;
}
