import { describe, expect, it } from "vitest";
import {
  buildTiles,
  indexStripeSessions,
  orderAmountCents,
  unlockKind,
  unmatchedStripeSessions,
  windowCounts,
  windowSums,
  type PracticeLite,
  type StripeSessionInfo,
} from "./metrics";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const PRICE = 19900;

function session(over: Partial<StripeSessionInfo>): StripeSessionInfo {
  return {
    sessionId: "cs_1",
    paymentIntentId: null,
    amountTotalCents: 0,
    livemode: true,
    practiceId: null,
    email: null,
    createdIso: daysAgo(1),
    paymentStatus: "paid",
    ...over,
  };
}

describe("windows", () => {
  it("buckets into 7 day, 30 day and all time", () => {
    expect(windowCounts([daysAgo(1), daysAgo(7), daysAgo(8), daysAgo(30), daysAgo(31), null], NOW)).toEqual({
      d7: 2,
      d30: 4,
      all: 6,
    });
  });
  it("sums values and ignores future dates for the windows", () => {
    expect(
      windowSums(
        [
          { at: daysAgo(2), value: 100 },
          { at: daysAgo(20), value: 50 },
          { at: daysAgo(-1), value: 7 },
        ],
        NOW,
      ),
    ).toEqual({ d7: 100, d30: 150, all: 157 });
  });
});

describe("unlockKind and orderAmountCents", () => {
  it("is none until paid_at is set", () => {
    expect(unlockKind({ paid_at: null, stripe_payment_id: "pi_1" })).toBe("none");
  });
  it("reads a cs_ id as a $0 promo unlock and pi_ as paid", () => {
    expect(unlockKind({ paid_at: daysAgo(1), stripe_payment_id: "cs_live_1" })).toBe("promo");
    expect(unlockKind({ paid_at: daysAgo(1), stripe_payment_id: "pi_1" })).toBe("paid");
  });
  it("prefers the Stripe amount when known", () => {
    expect(unlockKind({ paid_at: daysAgo(1), stripe_payment_id: "pi_1" }, { amountTotalCents: 0 })).toBe("promo");
    expect(orderAmountCents("paid", { amountTotalCents: 9950 }, PRICE)).toEqual({ cents: 9950, estimated: false });
    expect(orderAmountCents("paid", null, PRICE)).toEqual({ cents: PRICE, estimated: true });
    expect(orderAmountCents("promo", null, PRICE)).toEqual({ cents: 0, estimated: false });
  });
});

describe("buildTiles", () => {
  const practices: PracticeLite[] = [
    { id: "a", email: "a@dental.com", created_at: daysAgo(2), paid_at: daysAgo(1), stripe_payment_id: "pi_a" },
    { id: "b", email: "b@dental.com", created_at: daysAgo(20), paid_at: daysAgo(15), stripe_payment_id: "cs_live_b" },
    { id: "c", email: "c@dental.com", created_at: daysAgo(40), paid_at: daysAgo(40), stripe_payment_id: "pi_c" },
    { id: "d", email: "d@dental.com", created_at: daysAgo(3), paid_at: null, stripe_payment_id: null },
    // Test: team account, paid.
    { id: "t", email: "finley@qsbsrollover.com", created_at: daysAgo(1), paid_at: daysAgo(1), stripe_payment_id: "pi_demo_finley_seed" },
    // Test: Stripe test mode.
    { id: "s", email: "e@dental.com", created_at: daysAgo(1), paid_at: daysAgo(1), stripe_payment_id: "pi_s" },
  ];
  const stripeById = indexStripeSessions([
    session({ sessionId: "cs_a", paymentIntentId: "pi_a", amountTotalCents: 19900, practiceId: "a" }),
    session({ sessionId: "cs_s", paymentIntentId: "pi_s", amountTotalCents: 19900, livemode: false, practiceId: "s" }),
  ]);
  const tiles = buildTiles({
    practices,
    reportPracticeIds: new Set(["a", "b", "c", "t"]),
    stripeById,
    listPriceCents: PRICE,
    nowMs: NOW,
  });

  it("counts real customers only in the main tiles", () => {
    expect(tiles.real.signups).toEqual({ d7: 2, d30: 3, all: 4 });
    expect(tiles.real.reports).toEqual({ d7: null, d30: null, all: 3 });
    expect(tiles.real.paid).toEqual({ d7: 1, d30: 1, all: 2 });
    expect(tiles.real.promos).toEqual({ d7: 0, d30: 1, all: 1 });
    expect(tiles.real.revenueCents).toEqual({ d7: 19900, d30: 19900, all: 39800 });
  });
  it("keeps team and test-mode orders separate", () => {
    expect(tiles.test.signups.all).toBe(2);
    expect(tiles.test.paid.all).toBe(2);
    expect(tiles.test.revenueCents.all).toBe(39800);
    expect(tiles.test.reports.all).toBe(1);
  });
  it("marks revenue as estimated when a real paid order had no Stripe amount", () => {
    expect(tiles.revenueEstimated).toBe(true);
  });
});

describe("unmatchedStripeSessions", () => {
  it("finds completed checkouts whose practice is not unlocked", () => {
    const sessions = [
      session({ sessionId: "cs_ok", practiceId: "a" }),
      session({ sessionId: "cs_missing", practiceId: "z" }),
      session({ sessionId: "cs_unpaid", practiceId: "z", paymentStatus: "unpaid" }),
      session({ sessionId: "cs_other_product", practiceId: null }),
    ];
    const out = unmatchedStripeSessions(sessions, [
      { id: "a", paid_at: daysAgo(1) },
      { id: "z", paid_at: null },
    ]);
    expect(out.map((s) => s.sessionId)).toEqual(["cs_missing"]);
  });
});
