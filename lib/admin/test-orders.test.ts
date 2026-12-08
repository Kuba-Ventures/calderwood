import { describe, expect, it } from "vitest";
import { parseExtraTestEmails, testReason } from "./test-orders";

describe("testReason", () => {
  it("flags the team accounts, case-insensitively", () => {
    expect(testReason({ email: "finley@qsbsrollover.com" })).not.toBeNull();
    expect(testReason({ email: "Allen@Calderwood.com" })).not.toBeNull();
  });
  it("flags team and example domains and +test addresses", () => {
    expect(testReason({ email: "anyone@calderwood.com" })).not.toBeNull();
    expect(testReason({ email: "x@example.com" })).not.toBeNull();
    expect(testReason({ email: "office+test@gmail.com" })).not.toBeNull();
  });
  it("flags seed payment ids and Stripe test mode", () => {
    expect(testReason({ email: "dr@smile.com", stripePaymentId: "pi_demo_finley_seed" })).toBe("Seed data");
    expect(testReason({ email: "dr@smile.com", stripePaymentId: "pi_3Abc", livemode: false })).toBe(
      "Stripe test mode",
    );
  });
  it("leaves real customers alone", () => {
    expect(testReason({ email: "office@smiledental.com", stripePaymentId: "pi_3NxTESTaB", livemode: true })).toBeNull();
    expect(testReason({ email: "office@smiledental.com", stripePaymentId: "cs_live_a1" })).toBeNull();
    expect(testReason({ email: "office@smiledental.com" })).toBeNull();
  });
  it("honors extra emails", () => {
    const extra = parseExtraTestEmails(" Me@Home.com , notanemail,");
    expect(extra).toEqual(["me@home.com"]);
    expect(testReason({ email: "me@home.com" }, extra)).toBe("Team account");
  });
});
