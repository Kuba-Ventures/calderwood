// Plain-English labels for the admin practices table and health lists, plus
// the dollar and date formatting the admin page uses. Pure, unit tested.

import type { ParseConfidence, PracticeStatus } from "@/lib/types/pipeline";

/** "ok" reads normally, "warn" needs a look, "bad" is broken. Always paired with words, never color alone. */
export type Tone = "ok" | "warn" | "bad" | "neutral";

export type Label = { text: string; tone: Tone };

export type ScheduleLite = {
  schedule_type: "master" | "carrier";
  parse_confidence: ParseConfidence | null;
};

export function uploadStatus(schedules: ScheduleLite[]): Label {
  if (schedules.length === 0) return { text: "No upload", tone: "neutral" };
  const master = schedules.find((s) => s.schedule_type === "master");
  const carriers = schedules.filter((s) => s.schedule_type === "carrier").length;
  const suffix = carriers > 0 ? ` + ${carriers} carrier${carriers === 1 ? "" : "s"}` : "";
  if (!master) return { text: `Carrier files only (${carriers})`, tone: "warn" };
  switch (master.parse_confidence) {
    case "failed":
      return { text: `Read failed${suffix}`, tone: "bad" };
    case "low":
      return { text: `Uploaded, low confidence${suffix}`, tone: "warn" };
    default:
      return { text: `Uploaded${suffix}`, tone: "ok" };
  }
}

export function reportStatus(input: {
  status: PracticeStatus | null;
  hasReport: boolean;
  flagged: boolean;
}): Label {
  const { status, hasReport, flagged } = input;
  if ((status === "report_ready" || status === "delivered") && !hasReport) {
    return { text: "Report missing", tone: "bad" };
  }
  if (flagged && hasReport) return { text: "Check upload", tone: "warn" };
  switch (status) {
    case "awaiting_uploads":
      return { text: "Waiting for upload", tone: "neutral" };
    case "parsing":
      return { text: "Building report", tone: "warn" };
    case "review_queue":
      return { text: "Building PDF", tone: "warn" };
    case "report_ready":
      return { text: "Ready", tone: "ok" };
    case "delivered":
      return { text: "Delivered", tone: "ok" };
    default:
      return { text: hasReport ? "Ready" : "No report", tone: "neutral" };
  }
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatUsdCents(cents: number): string {
  return usd.format(Math.round(cents / 100));
}

const dateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not recorded";
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "Not recorded" : dateFmt.format(ms);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Not recorded";
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "Not recorded" : `${dateTimeFmt.format(ms)} ET`;
}

/** Page number from a query string value, clamped to 1..max. */
export function parsePage(raw: string | string[] | undefined, max = 1000): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const n = Number.parseInt(value ?? "1", 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, max);
}
