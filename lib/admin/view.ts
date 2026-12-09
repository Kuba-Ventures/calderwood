// Pure helpers for the /admin page layout: which tab and time range the URL
// asks for, and how to read one number out of a 7 day / 30 day / all time set.
// No I/O, so it is unit tested.

import type { WindowValues } from "@/lib/admin/metrics";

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
