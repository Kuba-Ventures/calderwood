// POST /api/admin/logout: clears the /admin session cookie on both admin
// paths and returns to the admin login page.

import { NextResponse } from "next/server";
import { clearSessionCookieHeaders } from "@/lib/admin/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const res = NextResponse.redirect(new URL("/admin/login?signed_out=1", request.url), 303);
  res.headers.set("Cache-Control", "no-store");
  for (const cookie of clearSessionCookieHeaders()) {
    res.headers.append("Set-Cookie", cookie);
  }
  return res;
}
