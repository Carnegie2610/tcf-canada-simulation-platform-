import { describe, it, expect } from "vitest";
import {
  buildClientErrorReport,
  createClientErrorDeduper,
  shouldIgnoreClientError,
} from "../clientReporter";
import { ClientErrorReportSchema, ERROR_LIMITS } from "../errorTickets";

describe("shouldIgnoreClientError", () => {
  it("ignores browser noise and extension errors", () => {
    expect(shouldIgnoreClientError("ResizeObserver loop completed with undelivered notifications.")).toBe(true);
    expect(shouldIgnoreClientError("Script error.")).toBe(true);
    expect(shouldIgnoreClientError("AbortError: The user aborted a request.")).toBe(true);
    expect(shouldIgnoreClientError("x is not defined", "chrome-extension://abc/content.js")).toBe(true);
    expect(shouldIgnoreClientError("   ")).toBe(true);
  });

  it("keeps real errors", () => {
    expect(shouldIgnoreClientError("Cannot read properties of undefined (reading 'map')")).toBe(false);
    expect(shouldIgnoreClientError("x is not defined", "https://objectif4c2.com/_next/app.js")).toBe(false);
  });
});

describe("createClientErrorDeduper", () => {
  it("sends the same key once per window", () => {
    const shouldSend = createClientErrorDeduper({ windowMs: 1000 });
    expect(shouldSend("k", 0)).toBe(true);
    expect(shouldSend("k", 500)).toBe(false);
    expect(shouldSend("k", 1000)).toBe(true);
  });

  it("caps the total per page load", () => {
    const shouldSend = createClientErrorDeduper({ maxPerPage: 3 });
    expect(["a", "b", "c", "d"].map((k) => shouldSend(k, 0))).toEqual([true, true, true, false]);
  });
});

describe("buildClientErrorReport", () => {
  it("truncates oversized input so it always passes the API schema", () => {
    const report = buildClientErrorReport({
      message: "m".repeat(ERROR_LIMITS.message * 2),
      stack: "s".repeat(ERROR_LIMITS.stack * 2),
      route: "/" + "r".repeat(ERROR_LIMITS.route * 2),
      kind: "error",
      digest: "d".repeat(500),
    });
    expect(ClientErrorReportSchema.safeParse(report).success).toBe(true);
  });

  it("strips query string and hash from the route", () => {
    expect(
      buildClientErrorReport({ message: "x", route: "/dashboard?token=secret#a", kind: "error" }).route
    ).toBe("/dashboard");
  });

  it("never sends an empty message", () => {
    expect(buildClientErrorReport({ message: "  ", route: "/", kind: "boundary" }).message).toBe("(sans message)");
  });
});
