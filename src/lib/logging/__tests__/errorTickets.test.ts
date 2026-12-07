import { describe, it, expect } from "vitest";
import {
  ClientErrorReportSchema,
  ERROR_LIMITS,
  ErrorTicketListQuerySchema,
  ErrorTicketUpdateSchema,
  buildStatusUpdate,
  clip,
  formatRelativeFr,
} from "../errorTickets";

const validReport = {
  message: "Cannot read properties of undefined (reading 'map')",
  stack: "TypeError: ...\n    at Foo (app.js:1:1)",
  route: "/dashboard/exams",
  kind: "error" as const,
};

describe("ClientErrorReportSchema", () => {
  it("accepts a valid report", () => {
    expect(ClientErrorReportSchema.safeParse(validReport).success).toBe(true);
  });

  it("accepts a report without optional stack/digest", () => {
    expect(
      ClientErrorReportSchema.safeParse({ message: "x", route: "/", kind: "boundary" }).success
    ).toBe(true);
  });

  it("rejects an oversized message", () => {
    const r = ClientErrorReportSchema.safeParse({ ...validReport, message: "x".repeat(ERROR_LIMITS.message + 1) });
    expect(r.success).toBe(false);
  });

  it("rejects an oversized stack", () => {
    const r = ClientErrorReportSchema.safeParse({ ...validReport, stack: "x".repeat(ERROR_LIMITS.stack + 1) });
    expect(r.success).toBe(false);
  });

  it("rejects an oversized route", () => {
    const r = ClientErrorReportSchema.safeParse({ ...validReport, route: "/" + "x".repeat(ERROR_LIMITS.route) });
    expect(r.success).toBe(false);
  });

  it("rejects an empty / whitespace message", () => {
    expect(ClientErrorReportSchema.safeParse({ ...validReport, message: "   " }).success).toBe(false);
  });

  it("rejects an unknown kind and wrong types", () => {
    expect(ClientErrorReportSchema.safeParse({ ...validReport, kind: "fatal" }).success).toBe(false);
    expect(ClientErrorReportSchema.safeParse({ ...validReport, message: 42 }).success).toBe(false);
    expect(ClientErrorReportSchema.safeParse(null).success).toBe(false);
    expect(ClientErrorReportSchema.safeParse("boom").success).toBe(false);
  });

  it("strips a client-sent user id (never trusted)", () => {
    const r = ClientErrorReportSchema.safeParse({ ...validReport, userId: "someone-else" });
    expect(r.success).toBe(true);
    if (r.success) expect("userId" in r.data).toBe(false);
  });
});

describe("ErrorTicketUpdateSchema", () => {
  it("accepts a status change", () => {
    expect(ErrorTicketUpdateSchema.safeParse({ status: "resolved" }).success).toBe(true);
  });

  it("accepts a note-only change, including clearing it", () => {
    expect(ErrorTicketUpdateSchema.safeParse({ admin_note: "cause: timeout" }).success).toBe(true);
    expect(ErrorTicketUpdateSchema.safeParse({ admin_note: null }).success).toBe(true);
  });

  it("rejects an empty update and unknown statuses", () => {
    expect(ErrorTicketUpdateSchema.safeParse({}).success).toBe(false);
    expect(ErrorTicketUpdateSchema.safeParse({ status: "solved" }).success).toBe(false);
  });

  it("rejects an oversized note", () => {
    expect(ErrorTicketUpdateSchema.safeParse({ admin_note: "x".repeat(4001) }).success).toBe(false);
  });
});

describe("ErrorTicketListQuerySchema", () => {
  it("applies defaults", () => {
    expect(ErrorTicketListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
  });

  it("coerces numeric strings and validates enums", () => {
    expect(ErrorTicketListQuerySchema.parse({ status: "open", source: "client", page: "3", pageSize: "10" })).toEqual({
      status: "open",
      source: "client",
      page: 3,
      pageSize: 10,
    });
  });

  it("rejects bad values", () => {
    expect(ErrorTicketListQuerySchema.safeParse({ status: "nope" }).success).toBe(false);
    expect(ErrorTicketListQuerySchema.safeParse({ pageSize: "500" }).success).toBe(false);
    expect(ErrorTicketListQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

describe("buildStatusUpdate", () => {
  const now = new Date("2026-12-07T10:00:00.000Z");

  it("stamps who/when on resolve", () => {
    expect(buildStatusUpdate("resolved", "admin-1", now)).toEqual({
      status: "resolved",
      resolved_at: "2026-12-07T10:00:00.000Z",
      resolved_by: "admin-1",
    });
  });

  it.each(["open", "in_progress", "ignored"] as const)("clears the stamp for %s", (status) => {
    expect(buildStatusUpdate(status, "admin-1", now)).toEqual({ status, resolved_at: null, resolved_by: null });
  });
});

describe("clip", () => {
  it("truncates long strings and passes null through", () => {
    expect(clip("abcdef", 3)).toBe("abc");
    expect(clip("ab", 3)).toBe("ab");
    expect(clip(null, 3)).toBeNull();
    expect(clip(undefined, 3)).toBeNull();
  });
});

describe("formatRelativeFr", () => {
  const now = new Date("2026-12-07T10:00:00.000Z");
  it.each([
    ["2026-12-07T09:59:30.000Z", "à l'instant"],
    ["2026-12-07T09:55:00.000Z", "il y a 5 min"],
    ["2026-12-07T07:00:00.000Z", "il y a 3 h"],
    ["2026-12-04T10:00:00.000Z", "il y a 3 j"],
  ])("%s → %s", (iso, expected) => {
    expect(formatRelativeFr(iso, now)).toBe(expected);
  });

  it("falls back to a date after 30 days and handles junk", () => {
    expect(formatRelativeFr("2026-09-01T10:00:00.000Z", now)).toBe("01/09/2026");
    expect(formatRelativeFr("not a date", now)).toBe("—");
  });
});
