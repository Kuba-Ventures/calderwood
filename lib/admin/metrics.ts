// Pure logic behind the /admin numbers: time windows, paid vs promo unlocks,
// revenue, and the top tiles. No I/O, so it is unit tested.

import { testReason } from "@/lib/admin/test-orders";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Counts or sums for the last 7 days, last 30 days and all time. Null means "not recorded". */
export type WindowValues = { d7: number | null; d30: number | null; all: number };

function toMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** Sum values into 7 day, 30 day and all-time buckets. Items without a date count toward all time only. */
export function windowSums(
  items: Array<{ at: string | null | undefined; value: number }>,
  nowMs: number,
): WindowValues {
  const out = { d7: 0, d30: 0, all: 0 };
  for (const item of items) {
    out.all += item.value;
    const ms = toMs(item.at);
    if (ms === null) continue;
    const age = nowMs - ms;
    if (age < 0) continue;
    if (age <= 7 * DAY_MS) out.d7 += item.value;
    if (age <= 30 * DAY_MS) out.d30 += item.value;
  }
  return out;
}

export function windowCounts(dates: Array<string | null | undefined>, nowMs: number): WindowValues {
  return windowSums(
    dates.map((at) => ({ at, value: 1 })),
    nowMs,
  );
}

/** What Stripe told us about one completed Checkout Session. */
export type StripeSessionInfo = {
  sessionId: string;
  paymentIntentId: string | null;
  amountTotalCents: number | null;
  livemode: boolean;
  practiceId: string | null;
  email: string | null;
  createdIso: string;
  paymentStatus: string;
};

export type UnlockKind = "paid" | "promo" | "none";

/**
 * How a practice unlocked its report.
 *
 * The database has no amount column. The Stripe webhook stores the payment
 * intent id ("pi_...") for a card payment and falls back to the Checkout
 * Session id ("cs_...") when there is no payment intent, which happens on a $0
 * checkout (a 100% off promo code). When Stripe's amount is available it wins.
 */
export function unlockKind(
  practice: { paid_at: string | null; stripe_payment_id: string | null },
  stripe?: Pick<StripeSessionInfo, "amountTotalCents"> | null,
): UnlockKind {
  if (!practice.paid_at) return "none";
  if (stripe && stripe.amountTotalCents !== null) {
    return stripe.amountTotalCents > 0 ? "paid" : "promo";
  }
  if ((practice.stripe_payment_id ?? "").startsWith("cs_")) return "promo";
  return "paid";
}

/** Revenue for one unlock, in cents. Falls back to list price when Stripe was not reached. */
export function orderAmountCents(
  kind: UnlockKind,
  stripe: Pick<StripeSessionInfo, "amountTotalCents"> | null | undefined,
  listPriceCents: number,
): { cents: number; estimated: boolean } {
  if (kind !== "paid") return { cents: 0, estimated: false };
  if (stripe && stripe.amountTotalCents !== null) {
    return { cents: stripe.amountTotalCents, estimated: false };
  }
  return { cents: listPriceCents, estimated: true };
}

/** Look up Stripe data for a stored stripe_payment_id (pi_ or cs_). */
export function indexStripeSessions(
  sessions: StripeSessionInfo[],
): Map<string, StripeSessionInfo> {
  const map = new Map<string, StripeSessionInfo>();
  for (const s of sessions) {
    map.set(s.sessionId, s);
    if (s.paymentIntentId) map.set(s.paymentIntentId, s);
  }
  return map;
}

export type PracticeLite = {
  id: string;
  email: string;
  created_at: string;
  paid_at: string | null;
  stripe_payment_id: string | null;
};

export type TileSet = {
  signups: WindowValues;
  reports: WindowValues;
  paid: WindowValues;
  revenueCents: WindowValues;
  promos: WindowValues;
};

export type Tiles = {
  /** Real customers only. */
  real: TileSet;
  /** Team accounts, seed data and Stripe test mode, shown separately. */
  test: TileSet;
  /** True when at least one revenue figure used list price because Stripe had no amount. */
  revenueEstimated: boolean;
};

function emptyAccumulator() {
  return {
    signups: [] as Array<string | null>,
    reports: 0,
    paid: [] as Array<string | null>,
    revenue: [] as Array<{ at: string | null; value: number }>,
    promos: [] as Array<string | null>,
  };
}

function finish(acc: ReturnType<typeof emptyAccumulator>, nowMs: number): TileSet {
  return {
    signups: windowCounts(acc.signups, nowMs),
    // reports has no created_at column, so only an all-time count is possible.
    reports: { d7: null, d30: null, all: acc.reports },
    paid: windowCounts(acc.paid, nowMs),
    revenueCents: windowSums(acc.revenue, nowMs),
    promos: windowCounts(acc.promos, nowMs),
  };
}

/**
 * Build the top tiles. Signups bucket by practices.created_at; paid, revenue
 * and promo bucket by practices.paid_at (when the webhook unlocked it).
 */
export function buildTiles(input: {
  practices: PracticeLite[];
  reportPracticeIds: Set<string>;
  stripeById: Map<string, StripeSessionInfo>;
  extraTestEmails?: string[];
  /** lib/stripe.ts REPORT_PRICE_USD_CENTS, passed in so this file stays free of server-only imports. */
  listPriceCents: number;
  nowMs: number;
}): Tiles {
  const real = emptyAccumulator();
  const test = emptyAccumulator();
  let revenueEstimated = false;

  for (const p of input.practices) {
    const stripe = p.stripe_payment_id ? input.stripeById.get(p.stripe_payment_id) ?? null : null;
    const isTest =
      testReason(
        { email: p.email, stripePaymentId: p.stripe_payment_id, livemode: stripe?.livemode ?? null },
        input.extraTestEmails,
      ) !== null;
    const acc = isTest ? test : real;

    acc.signups.push(p.created_at);
    if (input.reportPracticeIds.has(p.id)) acc.reports += 1;

    const kind = unlockKind(p, stripe);
    if (kind === "paid") {
      acc.paid.push(p.paid_at);
      const amount = orderAmountCents(kind, stripe, input.listPriceCents);
      if (amount.estimated && !isTest) revenueEstimated = true;
      acc.revenue.push({ at: p.paid_at, value: amount.cents });
    } else if (kind === "promo") {
      acc.promos.push(p.paid_at);
    }
  }

  return { real: finish(real, input.nowMs), test: finish(test, input.nowMs), revenueEstimated };
}

/**
 * Completed Stripe checkouts for a practice that the database does not show as
 * unlocked (for example, the webhook failed). Worth a look in the Health
 * section. Sessions without a practice id are skipped: they did not come from
 * this app's checkout, so they may belong to another product on the account.
 */
export function unmatchedStripeSessions(
  sessions: StripeSessionInfo[],
  practices: Array<Pick<PracticeLite, "id" | "paid_at">>,
): StripeSessionInfo[] {
  const unlocked = new Set(practices.filter((p) => p.paid_at).map((p) => p.id));
  return sessions.filter(
    (s) =>
      (s.paymentStatus === "paid" || s.paymentStatus === "no_payment_required") &&
      s.practiceId !== null &&
      !unlocked.has(s.practiceId),
  );
}
