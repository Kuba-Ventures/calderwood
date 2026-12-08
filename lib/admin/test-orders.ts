// Which practices and orders are ours (owner and team accounts, seed data,
// Stripe test mode) rather than real customers. Admin tiles leave these out of
// the counts and show them as a separate "test" line; tables keep them, with a
// "Test" label.

/** Owner and team accounts that sign up and buy to test the product. */
export const TEST_EMAILS = ["finley@qsbsrollover.com", "allen@calderwood.com"];

/** Whole domains that are always ours or reserved for examples. */
export const TEST_EMAIL_DOMAINS = [
  "calderwood.com",
  "qsbsrollover.com",
  "example.com",
  "example.org",
  "example.net",
];

export type TestCheckInput = {
  email: string | null | undefined;
  stripePaymentId?: string | null;
  /** From Stripe when we have the matching session. False means test mode. */
  livemode?: boolean | null;
};

/** Parse an optional comma-separated ADMIN_TEST_EMAILS list. */
export function parseExtraTestEmails(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes("@"));
}

/**
 * Returns a short plain-English reason when the record is a test, or null
 * for a real customer.
 */
export function testReason(
  input: TestCheckInput,
  extraEmails: string[] = [],
): string | null {
  const email = (input.email ?? "").trim().toLowerCase();
  if (email) {
    if (TEST_EMAILS.includes(email) || extraEmails.includes(email)) {
      return "Team account";
    }
    const domain = email.split("@")[1] ?? "";
    if (TEST_EMAIL_DOMAINS.includes(domain)) return "Team or example email";
    const local = email.split("@")[0] ?? "";
    if (/\+test\b/.test(local)) return "Test email";
  }
  const paymentId = (input.stripePaymentId ?? "").toLowerCase();
  if (paymentId && /(^|_)(demo|seed|test)(_|$)/.test(paymentId)) return "Seed data";
  if (input.livemode === false) return "Stripe test mode";
  return null;
}
