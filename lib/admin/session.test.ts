import { describe, expect, it } from "vitest";
import {
  ADMIN_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  clearSessionCookieHeaders,
  passwordMatches,
  sessionCookieHeaders,
  signSession,
  verifySession,
} from "./session";

const NOW = Date.parse("2026-12-08T12:00:00Z");

describe("passwordMatches", () => {
  it("accepts the exact password", () => {
    expect(passwordMatches("correct horse", "correct horse")).toBe(true);
  });
  it("rejects a wrong or different-length password", () => {
    expect(passwordMatches("correct hors", "correct horse")).toBe(false);
    expect(passwordMatches("", "correct horse")).toBe(false);
  });
  it("never matches when no password is configured", () => {
    expect(passwordMatches("", undefined)).toBe(false);
    expect(passwordMatches("", "")).toBe(false);
  });
});

describe("signSession / verifySession", () => {
  it("round-trips with the same password", () => {
    const v = signSession("pw", NOW);
    expect(verifySession(v, "pw", NOW)).toBe(true);
    expect(verifySession(v, "pw", NOW + (SESSION_TTL_SECONDS - 5) * 1000)).toBe(true);
  });
  it("is invalidated by a password change", () => {
    const v = signSession("old", NOW);
    expect(verifySession(v, "new", NOW)).toBe(false);
  });
  it("expires after the TTL", () => {
    const v = signSession("pw", NOW);
    expect(verifySession(v, "pw", NOW + (SESSION_TTL_SECONDS + 1) * 1000)).toBe(false);
  });
  it("rejects tampered or malformed values", () => {
    const v = signSession("pw", NOW);
    const [exp, sig] = v.split(".");
    expect(verifySession(`${Number(exp) + 3600}.${sig}`, "pw", NOW)).toBe(false);
    expect(verifySession(`${exp}.${sig}x`, "pw", NOW)).toBe(false);
    expect(verifySession("garbage", "pw", NOW)).toBe(false);
    expect(verifySession(".abc", "pw", NOW)).toBe(false);
    expect(verifySession("12a.abc", "pw", NOW)).toBe(false);
    expect(verifySession(undefined, "pw", NOW)).toBe(false);
  });
  it("rejects everything when no password is configured", () => {
    const v = signSession("pw", NOW);
    expect(verifySession(v, undefined, NOW)).toBe(false);
    expect(verifySession(v, "", NOW)).toBe(false);
  });
});

describe("cookie headers", () => {
  it("sets an httpOnly, Secure, Lax cookie on both admin paths", () => {
    const headers = sessionCookieHeaders("v", SESSION_TTL_SECONDS);
    expect(headers).toHaveLength(2);
    expect(headers[0]).toContain("Path=/admin;");
    expect(headers[1]).toContain("Path=/api/admin;");
    for (const h of headers) {
      expect(h.startsWith(`${ADMIN_COOKIE_NAME}=v;`)).toBe(true);
      expect(h).toContain("HttpOnly");
      expect(h).toContain("Secure");
      expect(h).toContain("SameSite=Lax");
      expect(h).toContain(`Max-Age=${SESSION_TTL_SECONDS}`);
    }
  });
  it("clears with an empty value and Max-Age=0", () => {
    for (const h of clearSessionCookieHeaders()) {
      expect(h.startsWith(`${ADMIN_COOKIE_NAME}=;`)).toBe(true);
      expect(h).toContain("Max-Age=0");
    }
  });
});
