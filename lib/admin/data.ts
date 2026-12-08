// Server-side reads for /admin. Read only: every call here is a select or a
// Stripe list. Uses the service-role Supabase client and the Stripe secret key,
// both of which stay on the server (this module is server-only).
//
// Every section loads on its own and reports its own error, so one failed
// query shows a message in that section instead of breaking the whole page.
// Every query has a row limit.

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { serviceSupabase } from "@/lib/db/server";
import { REPORT_PRICE_USD_CENTS, stripe } from "@/lib/stripe";
import { stripeSecretKey } from "@/lib/stripe-env";
import { assessFeeSanity } from "@/lib/computation/fee-sanity";
import type { CodeRow, ParseConfidence, PracticeStatus } from "@/lib/types/pipeline";
import {
  buildTiles,
  indexStripeSessions,
  orderAmountCents,
  unlockKind,
  unmatchedStripeSessions,
  type PracticeLite,
  type StripeSessionInfo,
  type Tiles,
  type UnlockKind,
} from "@/lib/admin/metrics";
import { parseExtraTestEmails, testReason } from "@/lib/admin/test-orders";
import { reportStatus, uploadStatus, type Label } from "@/lib/admin/status";

/** Max practices read for the tiles. The page says so if this is reached. */
export const TILE_ROW_CAP = 5000;
export const PRACTICES_PAGE_SIZE = 25;
export const ORDERS_LIMIT = 50;
export const HEALTH_LIMIT = 25;
/** Reports checked for the "Check upload" flag (each carries its code rows). */
export const FLAG_SCAN_LIMIT = 200;
const STRIPE_SESSION_LIMIT = 100;

export type Section<T> = { ok: true; data: T } | { ok: false; error: string };

async function section<T>(fn: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : typeof err === "object" && err && "message" in err
          ? String((err as { message: unknown }).message)
          : String(err);
    return { ok: false, error: message.slice(0, 300) };
  }
}

/** Unwrap a Supabase response into the row shape the caller names. Throws on error. */
function must<T>(res: { data: unknown; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return (res.data ?? []) as T;
}

// ---------------------------------------------------------------- Stripe

export type StripeLoad = {
  sessions: StripeSessionInfo[];
  /** Why Stripe data is missing, when it is. */
  note: string | null;
  mode: "live" | "test" | null;
};

/** Most recent completed Checkout Sessions. Never throws: Stripe is optional. */
async function loadStripe(): Promise<StripeLoad> {
  if (!stripeSecretKey()) {
    return { sessions: [], note: "No Stripe key on this deployment, so amounts use the $199 list price.", mode: null };
  }
  try {
    const list = await stripe().checkout.sessions.list({
      status: "complete",
      limit: STRIPE_SESSION_LIMIT,
    });
    const sessions: StripeSessionInfo[] = list.data.map((s) => ({
      sessionId: s.id,
      paymentIntentId:
        typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null,
      amountTotalCents: s.amount_total ?? null,
      livemode: s.livemode,
      practiceId: s.metadata?.practice_id ?? s.client_reference_id ?? null,
      email: s.customer_details?.email ?? s.customer_email ?? null,
      createdIso: new Date(s.created * 1000).toISOString(),
      paymentStatus: s.payment_status,
    }));
    const mode = sessions.length > 0 ? (sessions[0].livemode ? "live" : "test") : null;
    return {
      sessions,
      note: list.has_more
        ? `Stripe amounts cover the ${STRIPE_SESSION_LIMIT} most recent checkouts; older paid orders use the $199 list price.`
        : null,
      mode,
    };
  } catch (err) {
    return {
      sessions: [],
      note: `Could not reach Stripe (${err instanceof Error ? err.message.slice(0, 120) : "error"}), so amounts use the $199 list price.`,
      mode: null,
    };
  }
}

// ---------------------------------------------------------------- Tiles

export type TilesData = { tiles: Tiles; capped: boolean; extraTestEmails: string[] };

async function loadTiles(
  sb: SupabaseClient,
  stripeById: Map<string, StripeSessionInfo>,
  nowMs: number,
): Promise<TilesData & { practices: PracticeLite[] }> {
  const practices = must<PracticeLite[]>(
    await sb
      .from("practices")
      .select("id, email, created_at, paid_at, stripe_payment_id")
      .order("created_at", { ascending: false })
      .limit(TILE_ROW_CAP),
  );
  const reports = must<Array<{ practice_id: string }>>(
    await sb.from("reports").select("practice_id").limit(TILE_ROW_CAP),
  );
  const extraTestEmails = parseExtraTestEmails(process.env.ADMIN_TEST_EMAILS);
  const tiles = buildTiles({
    practices,
    reportPracticeIds: new Set(reports.map((r) => r.practice_id)),
    stripeById,
    extraTestEmails,
    listPriceCents: REPORT_PRICE_USD_CENTS,
    nowMs,
  });
  return { tiles, capped: practices.length >= TILE_ROW_CAP, extraTestEmails, practices };
}

// ---------------------------------------------------------------- Practices table

export type PracticeTableRow = {
  id: string;
  name: string | null;
  email: string;
  zip: string;
  signedUp: string;
  upload: Label;
  report: Label;
  unlock: UnlockKind;
  test: string | null;
  pdfUrl: string | null;
  shareToken: string | null;
};

type PracticeFull = {
  id: string;
  email: string;
  practice_name: string | null;
  zip5: string;
  created_at: string;
  paid_at: string | null;
  stripe_payment_id: string | null;
  status: PracticeStatus | null;
  share_token: string | null;
};

type ReportWithRows = {
  practice_id: string;
  pdf_url: string | null;
  code_rows: CodeRow[] | null;
};

function isFlagged(rows: CodeRow[] | null): boolean {
  return Array.isArray(rows) && rows.length > 0 && assessFeeSanity(rows).suspect;
}

async function loadPracticesPage(
  sb: SupabaseClient,
  page: number,
  stripeById: Map<string, StripeSessionInfo>,
  extraTestEmails: string[],
): Promise<{ rows: PracticeTableRow[]; total: number; page: number; pageSize: number }> {
  const from = (page - 1) * PRACTICES_PAGE_SIZE;
  const res = await sb
    .from("practices")
    .select(
      "id, email, practice_name, zip5, created_at, paid_at, stripe_payment_id, status, share_token",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, from + PRACTICES_PAGE_SIZE - 1);
  const practices = must<PracticeFull[]>(res);
  const total = res.count ?? practices.length;
  const ids = practices.map((p) => p.id);
  if (ids.length === 0) return { rows: [], total, page, pageSize: PRACTICES_PAGE_SIZE };

  const [schedules, reports] = await Promise.all([
    sb
      .from("fee_schedules")
      .select("practice_id, schedule_type, parse_confidence")
      .in("practice_id", ids)
      .limit(ids.length * 20),
    sb
      .from("reports")
      .select("practice_id, pdf_url, code_rows:computation_output->codeRows")
      .in("practice_id", ids)
      .limit(ids.length),
  ]);
  const scheduleRows = must<
    Array<{ practice_id: string; schedule_type: "master" | "carrier"; parse_confidence: ParseConfidence | null }>
  >(schedules);
  const reportRows = must<ReportWithRows[]>(reports);
  const reportBy = new Map(reportRows.map((r) => [r.practice_id, r]));

  const rows = practices.map((p): PracticeTableRow => {
    const report = reportBy.get(p.id) ?? null;
    const stripe = p.stripe_payment_id ? stripeById.get(p.stripe_payment_id) ?? null : null;
    return {
      id: p.id,
      name: p.practice_name,
      email: p.email,
      zip: p.zip5,
      signedUp: p.created_at,
      upload: uploadStatus(scheduleRows.filter((s) => s.practice_id === p.id)),
      report: reportStatus({
        status: p.status,
        hasReport: report !== null,
        flagged: report ? isFlagged(report.code_rows) : false,
      }),
      unlock: unlockKind(p, stripe),
      test: testReason(
        { email: p.email, stripePaymentId: p.stripe_payment_id, livemode: stripe?.livemode ?? null },
        extraTestEmails,
      ),
      pdfUrl: report?.pdf_url ?? null,
      shareToken: p.share_token,
    };
  });
  return { rows, total, page, pageSize: PRACTICES_PAGE_SIZE };
}

// ---------------------------------------------------------------- Orders

export type OrderRow = {
  practiceId: string;
  name: string | null;
  email: string;
  paidAt: string | null;
  kind: UnlockKind;
  amountCents: number;
  amountEstimated: boolean;
  reference: string | null;
  test: string | null;
};

async function loadOrders(
  sb: SupabaseClient,
  stripeById: Map<string, StripeSessionInfo>,
  extraTestEmails: string[],
): Promise<OrderRow[]> {
  const rows = must<
    Array<{
      id: string;
      email: string;
      practice_name: string | null;
      paid_at: string | null;
      stripe_payment_id: string | null;
    }>
  >(
    await sb
      .from("practices")
      .select("id, email, practice_name, paid_at, stripe_payment_id")
      .not("paid_at", "is", null)
      .order("paid_at", { ascending: false })
      .limit(ORDERS_LIMIT),
  );
  return rows.map((p) => {
    const stripe = p.stripe_payment_id ? stripeById.get(p.stripe_payment_id) ?? null : null;
    const kind = unlockKind(p, stripe);
    const amount = orderAmountCents(kind, stripe, REPORT_PRICE_USD_CENTS);
    return {
      practiceId: p.id,
      name: p.practice_name,
      email: p.email,
      paidAt: p.paid_at,
      kind,
      amountCents: amount.cents,
      amountEstimated: amount.estimated,
      reference: p.stripe_payment_id,
      test: testReason(
        { email: p.email, stripePaymentId: p.stripe_payment_id, livemode: stripe?.livemode ?? null },
        extraTestEmails,
      ),
    };
  });
}

// ---------------------------------------------------------------- Health

export type PipelineError = { at: string | null; phase: string; message: string; email: string | null };
export type ParseProblem = {
  at: string | null;
  email: string | null;
  file: string;
  confidence: ParseConfidence | null;
  notes: string | null;
};
export type FlaggedReport = { practiceId: string; email: string | null; name: string | null; pdfUrl: string | null };
export type StuckPractice = { email: string; name: string | null; status: PracticeStatus; signedUp: string };
export type AiCheck = {
  service: string;
  checkedAt: string;
  status: "working" | "down" | "unknown";
  failureKind: string | null;
  failureDetail: string | null;
};

export type HealthData = {
  pipelineErrors: Section<PipelineError[]>;
  parseProblems: Section<ParseProblem[]>;
  flagged: Section<{ reports: FlaggedReport[]; scanned: number; capped: boolean }>;
  stuck: Section<StuckPractice[]>;
  ai: Section<{ latest: AiCheck[]; downLast24h: number }>;
  unmatchedStripe: StripeSessionInfo[];
};

async function emailsFor(sb: SupabaseClient, ids: string[]) {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return new Map<string, { email: string; name: string | null }>();
  const rows = must<Array<{ id: string; email: string; practice_name: string | null }>>(
    await sb.from("practices").select("id, email, practice_name").in("id", unique).limit(unique.length),
  );
  return new Map(rows.map((r) => [r.id, { email: r.email, name: r.practice_name }]));
}

async function loadHealth(
  sb: SupabaseClient,
  stripeSessions: StripeSessionInfo[],
  allPractices: PracticeLite[] | null,
  nowMs: number,
): Promise<HealthData> {
  const pipelineErrors = section(async () => {
    const logs = must<
      Array<{ practice_id: string | null; phase: string; message: string; created_at: string | null }>
    >(
      await sb
        .from("pipeline_logs")
        .select("practice_id, phase, message, created_at")
        .eq("level", "error")
        .order("created_at", { ascending: false })
        .limit(HEALTH_LIMIT),
    );
    const who = await emailsFor(sb, logs.map((l) => l.practice_id ?? ""));
    return logs.map((l) => ({
      at: l.created_at,
      phase: l.phase,
      message: l.message.slice(0, 300),
      email: l.practice_id ? who.get(l.practice_id)?.email ?? null : null,
    }));
  });

  const parseProblems = section(async () => {
    const rows = must<
      Array<{
        practice_id: string | null;
        schedule_type: string;
        carrier: string | null;
        parse_confidence: ParseConfidence | null;
        parse_notes: string | null;
        created_at: string | null;
      }>
    >(
      await sb
        .from("fee_schedules")
        .select("practice_id, schedule_type, carrier, parse_confidence, parse_notes, created_at")
        .in("parse_confidence", ["failed", "low"])
        .order("created_at", { ascending: false })
        .limit(HEALTH_LIMIT),
    );
    const who = await emailsFor(sb, rows.map((r) => r.practice_id ?? ""));
    return rows.map((r) => ({
      at: r.created_at,
      email: r.practice_id ? who.get(r.practice_id)?.email ?? null : null,
      file: r.schedule_type === "master" ? "Office fees" : `Carrier: ${r.carrier ?? "unknown"}`,
      confidence: r.parse_confidence,
      notes: r.parse_notes ? r.parse_notes.slice(0, 200) : null,
    }));
  });

  const flagged = section(async () => {
    const rows = must<ReportWithRows[]>(
      await sb
        .from("reports")
        .select("practice_id, pdf_url, code_rows:computation_output->codeRows")
        .order("delivered_at", { ascending: false, nullsFirst: true })
        .limit(FLAG_SCAN_LIMIT),
    );
    const hits = rows.filter((r) => isFlagged(r.code_rows));
    const who = await emailsFor(sb, hits.map((r) => r.practice_id));
    return {
      reports: hits.map((r) => ({
        practiceId: r.practice_id,
        email: who.get(r.practice_id)?.email ?? null,
        name: who.get(r.practice_id)?.name ?? null,
        pdfUrl: r.pdf_url,
      })),
      scanned: rows.length,
      capped: rows.length >= FLAG_SCAN_LIMIT,
    };
  });

  const stuck = section(async () => {
    const rows = must<
      Array<{ email: string; practice_name: string | null; status: PracticeStatus; created_at: string }>
    >(
      await sb
        .from("practices")
        .select("email, practice_name, status, created_at")
        .in("status", ["parsing", "review_queue"])
        .order("created_at", { ascending: false })
        .limit(HEALTH_LIMIT),
    );
    return rows.map((r) => ({ email: r.email, name: r.practice_name, status: r.status, signedUp: r.created_at }));
  });

  const ai = section(async () => {
    const since = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
    const rows = must<
      Array<{
        service: string;
        checked_at: string;
        status: "working" | "down" | "unknown";
        failure_kind: string | null;
        failure_detail: string | null;
      }>
    >(
      await sb
        .from("ai_service_checks")
        .select("service, checked_at, status, failure_kind, failure_detail")
        .gte("checked_at", since)
        .order("checked_at", { ascending: false })
        .limit(200),
    );
    const latestBy = new Map<string, AiCheck>();
    for (const r of rows) {
      if (!latestBy.has(r.service)) {
        latestBy.set(r.service, {
          service: r.service,
          checkedAt: r.checked_at,
          status: r.status,
          failureKind: r.failure_kind,
          failureDetail: r.failure_detail ? r.failure_detail.slice(0, 200) : null,
        });
      }
    }
    return {
      latest: Array.from(latestBy.values()),
      downLast24h: rows.filter((r) => r.status === "down").length,
    };
  });

  const [a, b, c, d, e] = await Promise.all([pipelineErrors, parseProblems, flagged, stuck, ai]);
  return {
    pipelineErrors: a,
    parseProblems: b,
    flagged: c,
    stuck: d,
    ai: e,
    unmatchedStripe: allPractices ? unmatchedStripeSessions(stripeSessions, allPractices) : [],
  };
}

// ---------------------------------------------------------------- Entry point

export type AdminData = {
  generatedAt: string;
  stripe: Omit<StripeLoad, "sessions">;
  tiles: Section<TilesData>;
  practices: Section<Awaited<ReturnType<typeof loadPracticesPage>>>;
  orders: Section<OrderRow[]>;
  health: HealthData | null;
  setupError: string | null;
};

export async function loadAdminData(page: number): Promise<AdminData> {
  const nowMs = Date.now();
  const generatedAt = new Date(nowMs).toISOString();
  let sb: SupabaseClient;
  try {
    sb = serviceSupabase();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const fail = { ok: false as const, error: msg };
    return {
      generatedAt,
      stripe: { note: null, mode: null },
      tiles: fail,
      practices: fail,
      orders: fail,
      health: null,
      setupError: msg,
    };
  }

  const stripeLoad = await loadStripe();
  const stripeById = indexStripeSessions(stripeLoad.sessions);
  const extraTestEmails = parseExtraTestEmails(process.env.ADMIN_TEST_EMAILS);

  const tilesFull = await section(() => loadTiles(sb, stripeById, nowMs));
  const [practices, orders, health] = await Promise.all([
    section(() => loadPracticesPage(sb, page, stripeById, extraTestEmails)),
    section(() => loadOrders(sb, stripeById, extraTestEmails)),
    loadHealth(sb, stripeLoad.sessions, tilesFull.ok ? tilesFull.data.practices : null, nowMs),
  ]);

  const tiles: Section<TilesData> = tilesFull.ok
    ? {
        ok: true,
        data: {
          tiles: tilesFull.data.tiles,
          capped: tilesFull.data.capped,
          extraTestEmails: tilesFull.data.extraTestEmails,
        },
      }
    : tilesFull;

  return {
    generatedAt,
    stripe: { note: stripeLoad.note, mode: stripeLoad.mode },
    tiles,
    practices,
    orders,
    health,
    setupError: null,
  };
}
