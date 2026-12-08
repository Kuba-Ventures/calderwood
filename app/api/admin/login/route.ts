// POST /api/admin/login: the /admin password lock. The /admin/login form posts
// here. Compares the password to ADMIN_PASSWORD in constant time, waits a
// moment on a wrong guess, and on success sets the httpOnly admin session
// cookie (scoped to /admin and /api/admin) and sends the browser to /admin.
//
// This is separate from Supabase user auth and does not touch it.

import { NextResponse } from "next/server";
import {
  FAILED_LOGIN_DELAY_MS,
  SESSION_TTL_SECONDS,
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
  if (!expected) return redirectTo(request, "/admin/login?error=setup");

  let password = "";
  try {
    const form = await request.formData();
    const value = form.get("password");
    password = typeof value === "string" ? value.slice(0, 512) : "";
  } catch {
    password = "";
  }

  if (!passwordMatches(password, expected)) {
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return redirectTo(request, "/admin/login?error=wrong");
  }

  const res = redirectTo(request, "/admin");
  for (const cookie of sessionCookieHeaders(signSession(expected), SESSION_TTL_SECONDS)) {
    res.headers.append("Set-Cookie", cookie);
  }
  return res;
}
