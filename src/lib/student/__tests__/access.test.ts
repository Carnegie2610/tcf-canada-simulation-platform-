import { describe, it, expect } from "vitest";
import { skillAccess } from "../access";

const now = new Date("2026-12-19T12:00:00Z");
const future = "2027-01-19T12:00:00Z";
const past = "2026-12-01T12:00:00Z";

describe("skillAccess", () => {
  it("is 'none' for a fresh sign-up (no expiry, quota 0)", () => {
    expect(skillAccess({ quota: 0, remaining: 0, expiresAt: null }, now)).toBe("none");
  });
  it("is 'none' for a skill not bought even when the other one is active", () => {
    expect(skillAccess({ quota: 0, remaining: 0, expiresAt: future }, now)).toBe("none");
  });
  it("is 'expired' past the expiry date", () => {
    expect(skillAccess({ quota: 40, remaining: 10, expiresAt: past }, now)).toBe("expired");
  });
  it("is 'exhausted' when every simulation is used", () => {
    expect(skillAccess({ quota: 40, remaining: 0, expiresAt: future }, now)).toBe("exhausted");
  });
  it("is 'active' with quota left before expiry", () => {
    expect(skillAccess({ quota: 40, remaining: 1, expiresAt: future }, now)).toBe("active");
  });
});
