// Pure helpers for the /admin page layout: which tab and time range the URL
// asks for, and how to read one number out of a 7 day / 30 day / all time set.
// No I/O, so it is unit tested.

import type { HealthData } from "@/lib/admin/data";
import type { WindowValues } from "@/lib/admin/metrics";
import { testReason } from "@/lib/admin/test-orders";

export const ADMIN_TABS = [
  { id: "numbers", label: "Numbers" },
  { id: "practices", label: "Practices" },
  { id: "orders", label: "Orders" },
  { id: "health", label: "Health" },
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number]["id"];

export const ADMIN_RANGES = [
  { id: "7d", label: "7 days", long: "the last 7 days" },
  { id: "30d", label: "30 days", long: "the last 30 days" },
  { id: "all", label: "All time", long: "all time" },
] as const;
export type AdminRange = (typeof ADMIN_RANGES)[number]["id"];

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

export function parseTab(raw: string | string[] | undefined): AdminTab {
  const v = first(raw);
  return ADMIN_TABS.find((t) => t.id === v)?.id ?? "numbers";
}

export function parseRange(raw: string | string[] | undefined): AdminRange {
  const v = first(raw);
  return ADMIN_RANGES.find((r) => r.id === v)?.id ?? "all";
}

export function rangeLong(range: AdminRange): string {
  return ADMIN_RANGES.find((r) => r.id === range)!.long;
}

/** The value for one range. Null means the database does not record dates for it. */
export function pickWindow(values: WindowValues, range: AdminRange): number | null {
  if (range === "7d") return values.d7;
  if (range === "30d") return values.d30;
  return values.all;
}

/** Link to an admin view, leaving out the defaults so URLs stay short. */
export function adminHref(opts: { tab?: AdminTab; range?: AdminRange; page?: number }): string {
  const q = new URLSearchParams();
  if (opts.tab && opts.tab !== "numbers") q.set("tab", opts.tab);
  if (opts.range && opts.range !== "all") q.set("range", opts.range);
  if (opts.page && opts.page > 1) q.set("page", String(opts.page));
  const s = q.toString();
  return s ? `/admin?${s}` : "/admin";
}

/**
 * How many health items need a look from real customers. Team, example and
 * Stripe test-mode records are left out, the same way the Numbers tiles leave
 * them out. AI service problems always count. Null when health could not load.
 */
export function realHealthIssues(health: HealthData | null, extraTestEmails: string[] = []): number | null {
  if (!health) return null;
  const real = (email: string | null | undefined) => testReason({ email }, extraTestEmails) === null;
  let n = health.unmatchedStripe.filter((s) => testReason({ email: s.email, livemode: s.livemode }, extraTestEmails) === null).length;
  if (health.ai.ok) n += health.ai.data.latest.filter((c) => c.status !== "working").length;
  if (health.flagged.ok) n += health.flagged.data.reports.filter((r) => real(r.email)).length;
  if (health.parseProblems.ok) n += health.parseProblems.data.filter((p) => real(p.email)).length;
  if (health.stuck.ok) n += health.stuck.data.filter((s) => real(s.email)).length;
  return n;
}
