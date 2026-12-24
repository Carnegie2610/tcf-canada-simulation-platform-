import { describe, it, expect } from "vitest";
import {
  buildClientErrorReport,
  createClientErrorDeduper,
  isChunkLoadError,
  isConnectionError,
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

  it("ignores scripts injected by browsers, but not similar errors of ours", () => {
    expect(shouldIgnoreClientError("Can't find variable: EmptyRanges")).toBe(true);
    expect(shouldIgnoreClientError("swbrowser is not defined")).toBe(true);
    expect(shouldIgnoreClientError("xbrowser is not defined")).toBe(true);
    expect(shouldIgnoreClientError("browser is not defined")).toBe(false);
  });

  it("still files an unhandled network failure: it means a missing catch", () => {
    expect(shouldIgnoreClientError("Failed to fetch")).toBe(false);
  });

  it("keeps real errors", () => {
    expect(shouldIgnoreClientError("Cannot read properties of undefined (reading 'map')")).toBe(false);
    expect(shouldIgnoreClientError("x is not defined", "https://objectif4c2.com/_next/app.js")).toBe(false);
  });
});

describe("isConnectionError / isChunkLoadError", () => {
  it("recognises each browser's wording", () => {
    for (const m of [
      "Failed to fetch",
      "Load failed",
      "network error",
      "NetworkError when attempting to fetch resource.",
      "Error in input stream",
      "Connection closed.",
    ]) {
      expect(isConnectionError(new TypeError(m))).toBe(true);
    }
    expect(isConnectionError(new Error("Failed to fetch exam 12: bad id"))).toBe(false);
  });

  it("recognises a script that could not be downloaded", () => {
    expect(isChunkLoadError(new Error("Failed to load chunk /_next/static/chunks/a.js from module 1"))).toBe(true);
    expect(isChunkLoadError(new Error("Cannot read properties of null"))).toBe(false);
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
