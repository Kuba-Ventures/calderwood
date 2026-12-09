import { describe, expect, it } from "vitest";
import {
  ADMIN_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  clearSessionCookieHeaders,
  passwordMatches,
  sessionCookieHeaders,
  isAllowedEmail,
  readSession,
  signSession,
} from "./session";

const ALLOW = "finley@qsbsrollover.com, Patrick@QSBSRollover.com ,brady@qsbsrollover.com";
const ME = "finley@qsbsrollover.com";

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

describe("isAllowedEmail", () => {
  it("matches listed emails, ignoring case and spaces", () => {
    expect(isAllowedEmail("finley@qsbsrollover.com", ALLOW)).toBe(true);
    expect(isAllowedEmail("  PATRICK@qsbsrollover.com ", ALLOW)).toBe(true);
  });
  it("rejects anyone not listed, and everyone when the list is empty", () => {
    expect(isAllowedEmail("stranger@qsbsrollover.com", ALLOW)).toBe(false);
    expect(isAllowedEmail("", ALLOW)).toBe(false);
    expect(isAllowedEmail(ME, "")).toBe(false);
    expect(isAllowedEmail(ME, undefined)).toBe(false);
  });
});

describe("signSession / readSession", () => {
  it("round-trips with the same password and returns the email", () => {
    const v = signSession("pw", "Finley@QSBSRollover.com", NOW);
    expect(readSession(v, "pw", ALLOW, NOW)).toBe(ME);
    expect(readSession(v, "pw", ALLOW, NOW + (SESSION_TTL_SECONDS - 5) * 1000)).toBe(ME);
  });
  it("is invalidated by a password change", () => {
    const v = signSession("old", ME, NOW);
    expect(readSession(v, "new", ALLOW, NOW)).toBeNull();
  });
  it("is invalidated when the email is removed from the allowlist", () => {
    const v = signSession("pw", ME, NOW);
    expect(readSession(v, "pw", "brady@qsbsrollover.com", NOW)).toBeNull();
  });
  it("expires after the TTL", () => {
    const v = signSession("pw", ME, NOW);
    expect(readSession(v, "pw", ALLOW, NOW + (SESSION_TTL_SECONDS + 1) * 1000)).toBeNull();
  });
  it("rejects tampered or malformed values", () => {
    const v = signSession("pw", ME, NOW);
    const [email, exp, sig] = v.split(".");
    const other = Buffer.from("brady@qsbsrollover.com").toString("base64url");
    expect(readSession(`${other}.${exp}.${sig}`, "pw", ALLOW, NOW)).toBeNull();
    expect(readSession(`${email}.${Number(exp) + 3600}.${sig}`, "pw", ALLOW, NOW)).toBeNull();
    expect(readSession(`${email}.${exp}.${sig}x`, "pw", ALLOW, NOW)).toBeNull();
    expect(readSession(`${exp}.${sig}`, "pw", ALLOW, NOW)).toBeNull();
    expect(readSession("garbage", "pw", ALLOW, NOW)).toBeNull();
    expect(readSession(`${email}.12a.${sig}`, "pw", ALLOW, NOW)).toBeNull();
    expect(readSession(undefined, "pw", ALLOW, NOW)).toBeNull();
  });
  it("never verifies without a configured password", () => {
    const v = signSession("pw", ME, NOW);
    expect(readSession(v, undefined, ALLOW, NOW)).toBeNull();
    expect(readSession(v, "", ALLOW, NOW)).toBeNull();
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
