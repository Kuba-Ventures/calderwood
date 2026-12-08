import { describe, expect, it } from "vitest";
import { formatDate, formatUsdCents, parsePage, reportStatus, uploadStatus } from "./status";

describe("uploadStatus", () => {
  it("describes each upload state in words", () => {
    expect(uploadStatus([]).text).toBe("No upload");
    expect(uploadStatus([{ schedule_type: "master", parse_confidence: "high" }])).toEqual({
      text: "Uploaded",
      tone: "ok",
    });
    expect(
      uploadStatus([
        { schedule_type: "master", parse_confidence: "failed" },
        { schedule_type: "carrier", parse_confidence: "high" },
      ]),
    ).toEqual({ text: "Read failed + 1 carrier", tone: "bad" });
    expect(uploadStatus([{ schedule_type: "master", parse_confidence: "low" }]).tone).toBe("warn");
    expect(uploadStatus([{ schedule_type: "carrier", parse_confidence: "high" }]).tone).toBe("warn");
  });
});

describe("reportStatus", () => {
  it("flags a ready practice with no report row", () => {
    expect(reportStatus({ status: "delivered", hasReport: false, flagged: false }).text).toBe("Report missing");
  });
  it("shows Check upload for flagged reports", () => {
    expect(reportStatus({ status: "report_ready", hasReport: true, flagged: true }).text).toBe("Check upload");
  });
  it("maps the pipeline statuses", () => {
    expect(reportStatus({ status: "awaiting_uploads", hasReport: false, flagged: false }).text).toBe(
      "Waiting for upload",
    );
    expect(reportStatus({ status: "delivered", hasReport: true, flagged: false }).text).toBe("Delivered");
  });
});

describe("formatting", () => {
  it("formats dollars from cents", () => {
    expect(formatUsdCents(19900)).toBe("$199");
    expect(formatUsdCents(1990000)).toBe("$19,900");
  });
  it("formats dates in Eastern time and handles missing values", () => {
    expect(formatDate("2026-12-08T03:00:00Z")).toBe("Dec 7, 2026");
    expect(formatDate(null)).toBe("Not recorded");
  });
  it("clamps page numbers", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage(["3"])).toBe(3);
    expect(parsePage("99999")).toBe(1000);
  });
});
