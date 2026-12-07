import { describe, it, expect } from "vitest";
import { fingerprintError, normalizeErrorText, normalizeRoute } from "../fingerprint";

describe("normalizeErrorText", () => {
  it("replaces UUIDs", () => {
    expect(normalizeErrorText("Submission 3f2b8c1e-9d4a-4b7e-8f21-0a1b2c3d4e5f not found")).toBe(
      "Submission :id not found"
    );
  });

  it("replaces emails", () => {
    expect(normalizeErrorText("No profile for jane.doe+test@example.com")).toBe("No profile for :email");
  });

  it("replaces long mixed hex tokens but keeps ordinary words", () => {
    expect(normalizeErrorText("bad token a1b2c3d4e5f6 in fallback deadline")).toBe(
      "bad token :hex in fallback deadline"
    );
  });

  it("replaces numbers and timestamps", () => {
    expect(normalizeErrorText("Timeout after 4500ms at 2026-12-07T06:24:58.077Z")).toBe(
      "Timeout after :nms at :n-:n-:nT:n::n::n.:nZ"
    );
  });

  it("collapses whitespace and trims", () => {
    expect(normalizeErrorText("  a \n\t b  ")).toBe("a b");
  });

  it("caps length at 300 chars", () => {
    expect(normalizeErrorText("x".repeat(1000))).toHaveLength(300);
  });
});

describe("normalizeRoute", () => {
  it("drops query string and hash, normalizes ids, lowercases", () => {
    expect(normalizeRoute("/Dashboard/exams/3f2b8c1e-9d4a-4b7e-8f21-0a1b2c3d4e5f?tab=2#x")).toBe(
      "/dashboard/exams/:id"
    );
  });

  it("handles null and empty", () => {
    expect(normalizeRoute(null)).toBe("");
    expect(normalizeRoute("")).toBe("");
  });
});

describe("fingerprintError", () => {
  it("returns a 64-char hex digest", () => {
    expect(fingerprintError("api", "/api/x", "boom")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("groups the same bug across different ids, numbers and query strings", () => {
    const a = fingerprintError(
      "api",
      "/api/student/submissions/3f2b8c1e-9d4a-4b7e-8f21-0a1b2c3d4e5f?x=1",
      "Row 3f2b8c1e-9d4a-4b7e-8f21-0a1b2c3d4e5f missing after 120ms"
    );
    const b = fingerprintError(
      "api",
      "/api/student/submissions/0a1b2c3d-1111-4222-8333-444455556666",
      "Row 0a1b2c3d-1111-4222-8333-444455556666 missing after 87ms"
    );
    expect(a).toBe(b);
  });

  it("separates different messages", () => {
    expect(fingerprintError("api", "/api/x", "boom")).not.toBe(fingerprintError("api", "/api/x", "bang"));
  });

  it("separates different sources and routes", () => {
    expect(fingerprintError("api", "/a", "boom")).not.toBe(fingerprintError("client", "/a", "boom"));
    expect(fingerprintError("api", "/a", "boom")).not.toBe(fingerprintError("api", "/b", "boom"));
  });
});
