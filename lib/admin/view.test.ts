import { describe, expect, it } from "vitest";
import { adminHref, parseRange, parseTab, pickWindow, realHealthIssues } from "./view";

describe("parseTab", () => {
  it("reads known tabs and falls back to numbers", () => {
    expect(parseTab("orders")).toBe("orders");
    expect(parseTab(["health", "orders"])).toBe("health");
    expect(parseTab("nope")).toBe("numbers");
    expect(parseTab(undefined)).toBe("numbers");
  });
});

describe("parseRange", () => {
  it("reads known ranges and falls back to all time", () => {
    expect(parseRange("7d")).toBe("7d");
    expect(parseRange("30d")).toBe("30d");
    expect(parseRange("90d")).toBe("all");
    expect(parseRange(undefined)).toBe("all");
  });
});

describe("pickWindow", () => {
  it("returns the value for the range, null when not recorded", () => {
    const v = { d7: 1, d30: 3, all: 9 };
    expect(pickWindow(v, "7d")).toBe(1);
    expect(pickWindow(v, "30d")).toBe(3);
    expect(pickWindow(v, "all")).toBe(9);
    expect(pickWindow({ d7: null, d30: null, all: 4 }, "30d")).toBeNull();
  });
});

describe("adminHref", () => {
  it("drops defaults and keeps the rest", () => {
    expect(adminHref({})).toBe("/admin");
    expect(adminHref({ tab: "numbers", range: "all", page: 1 })).toBe("/admin");
    expect(adminHref({ tab: "practices", page: 2 })).toBe("/admin?tab=practices&page=2");
    expect(adminHref({ range: "30d" })).toBe("/admin?range=30d");
  });
});

describe("realHealthIssues", () => {
  const ok = <T,>(data: T) => ({ ok: true as const, data });
  const base = {
    pipelineErrors: ok([]),
    parseProblems: ok([] as Array<{ at: null; email: string | null; file: string; confidence: null; notes: null }>),
    flagged: ok({ reports: [] as Array<{ practiceId: string; email: string | null; name: null; pdfUrl: null }>, scanned: 0, capped: false }),
    stuck: ok([] as Array<{ email: string; name: null; status: "parsing"; signedUp: string }>),
    ai: ok({ latest: [] as Array<{ service: string; checkedAt: string; status: "working" | "down" | "unknown"; failureKind: null; failureDetail: null }>, downLast24h: 0 }),
    unmatchedStripe: [],
  };

  it("is null when health did not load", () => {
    expect(realHealthIssues(null)).toBeNull();
  });

  it("leaves team and example records out", () => {
    const health = {
      ...base,
      flagged: ok({
        reports: [
          { practiceId: "1", email: "finley+greenwich@qsbsrollover.com", name: null, pdfUrl: null },
          { practiceId: "2", email: "office@realdental.com", name: null, pdfUrl: null },
        ],
        scanned: 2,
        capped: false,
      }),
      stuck: ok([{ email: "staff@example.com", name: null, status: "parsing" as const, signedUp: "2026-12-01" }]),
      parseProblems: ok([{ at: null, email: "mgr@extra.com", file: "a.pdf", confidence: null, notes: null }]),
    };
    expect(realHealthIssues(health)).toBe(2);
    expect(realHealthIssues(health, ["mgr@extra.com"])).toBe(1);
  });

  it("always counts AI service problems", () => {
    const health = {
      ...base,
      ai: ok({
        latest: [
          { service: "claude", checkedAt: "2026-12-09", status: "down" as const, failureKind: null, failureDetail: null },
          { service: "backup", checkedAt: "2026-12-09", status: "working" as const, failureKind: null, failureDetail: null },
        ],
        downLast24h: 1,
      }),
    };
    expect(realHealthIssues(health)).toBe(1);
  });
});
