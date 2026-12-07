import { describe, expect, it } from "vitest";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_MAX_AGE_SECONDS,
  CONSENT_VERSION,
  buildConsentCookie,
  createConsent,
  needsConsentPrompt,
  parseConsent,
  readCookieValue,
  serializeConsent,
  shouldRunAnalytics,
} from "../consent";

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

describe("serializeConsent / parseConsent", () => {
  it("round-trips an accept and a refuse", () => {
    for (const analytics of [true, false]) {
      const state = createConsent(analytics, NOW);
      expect(parseConsent(serializeConsent(state), NOW)).toEqual({
        v: CONSENT_VERSION,
        analytics,
        ts: NOW,
      });
    }
  });

  it("treats a missing cookie as no consent", () => {
    expect(parseConsent(null, NOW)).toBeNull();
    expect(parseConsent(undefined, NOW)).toBeNull();
    expect(parseConsent("", NOW)).toBeNull();
  });

  it.each([
    ["not JSON", "yes"],
    ["broken percent-encoding", "%E0%A4%A"],
    ["JSON array", encodeURIComponent("[1,2]")],
    ["analytics as string", encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION, analytics: "true", ts: NOW }))],
    ["missing ts", encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION, analytics: true }))],
    ["negative ts", encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION, analytics: true, ts: -5 }))],
  ])("treats a malformed cookie (%s) as no consent", (_label, raw) => {
    expect(parseConsent(raw, NOW)).toBeNull();
  });

  it("re-asks when the consent version changed", () => {
    const old = encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION - 1, analytics: true, ts: NOW }));
    const future = encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION + 1, analytics: true, ts: NOW }));
    expect(parseConsent(old, NOW)).toBeNull();
    expect(parseConsent(future, NOW)).toBeNull();
  });

  it("expires after the max age", () => {
    const maxAgeMs = CONSENT_MAX_AGE_SECONDS * 1000;
    const fresh = serializeConsent(createConsent(true, NOW - maxAgeMs + DAY));
    const stale = serializeConsent(createConsent(true, NOW - maxAgeMs - DAY));
    expect(parseConsent(fresh, NOW)).not.toBeNull();
    expect(parseConsent(stale, NOW)).toBeNull();
  });

  it("rejects a far-future timestamp but tolerates small clock skew", () => {
    expect(parseConsent(serializeConsent(createConsent(true, NOW + 60_000)), NOW)).not.toBeNull();
    expect(parseConsent(serializeConsent(createConsent(true, NOW + 30 * DAY)), NOW)).toBeNull();
  });

  it("keeps the consent window between 6 and 13 months", () => {
    expect(CONSENT_MAX_AGE_SECONDS).toBeGreaterThanOrEqual(60 * 60 * 24 * 180);
    expect(CONSENT_MAX_AGE_SECONDS).toBeLessThanOrEqual(60 * 60 * 24 * 395);
  });
});

describe("buildConsentCookie", () => {
  it("builds a first-party, Lax, path-wide cookie with the max age", () => {
    const cookie = buildConsentCookie(createConsent(true, NOW), { secure: false });
    expect(cookie.startsWith(`${CONSENT_COOKIE_NAME}=`)).toBe(true);
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain(`Max-Age=${CONSENT_MAX_AGE_SECONDS}`);
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("Secure");
    expect(cookie).not.toContain("Domain=");
  });

  it("adds Secure on https", () => {
    expect(buildConsentCookie(createConsent(false, NOW), { secure: true })).toContain("; Secure");
  });

  it("produces a value that parses back from a document.cookie string", () => {
    const state = createConsent(true, NOW);
    const pair = buildConsentCookie(state, { secure: true }).split(";")[0];
    const jar = `theme=dark; ${pair}; ph_abc_posthog=xyz`;
    expect(parseConsent(readCookieValue(jar, CONSENT_COOKIE_NAME), NOW)).toEqual(state);
  });
});

describe("readCookieValue", () => {
  it("finds the exact cookie name only", () => {
    const jar = "x_o4c2_consent=wrong; o4c2_consent=right; other=1";
    expect(readCookieValue(jar, "o4c2_consent")).toBe("right");
    expect(readCookieValue(jar, "missing")).toBeNull();
    expect(readCookieValue("", "o4c2_consent")).toBeNull();
  });

  it("keeps '=' inside the value", () => {
    expect(readCookieValue("a=b=c", "a")).toBe("b=c");
  });
});

describe("shouldRunAnalytics / needsConsentPrompt", () => {
  it("runs PostHog only on an explicit yes", () => {
    expect(shouldRunAnalytics(createConsent(true, NOW))).toBe(true);
    expect(shouldRunAnalytics(createConsent(false, NOW))).toBe(false);
    expect(shouldRunAnalytics(null)).toBe(false);
  });

  it("never runs PostHog from a malformed or outdated cookie", () => {
    expect(shouldRunAnalytics(parseConsent("garbage", NOW))).toBe(false);
    const outdated = encodeURIComponent(JSON.stringify({ v: 0, analytics: true, ts: NOW }));
    expect(shouldRunAnalytics(parseConsent(outdated, NOW))).toBe(false);
  });

  it("shows the banner only when no valid choice exists", () => {
    expect(needsConsentPrompt(null)).toBe(true);
    expect(needsConsentPrompt(createConsent(false, NOW))).toBe(false);
    expect(needsConsentPrompt(createConsent(true, NOW))).toBe(false);
  });
});
