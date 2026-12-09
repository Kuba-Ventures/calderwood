import { describe, expect, it } from "vitest";
import { adminHref, parseRange, parseTab, pickWindow } from "./view";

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
