import { z } from "zod";

// Isomorphic (no browser/server APIs): shared by the banner, the PostHog
// gate and the tests.

export const CONSENT_COOKIE_NAME = "o4c2_consent";

/**
 * Bump when the cookie categories change (e.g. a new third-party tool), so
 * every visitor is asked again instead of a stale "yes" covering something
 * they never saw.
 */
export const CONSENT_VERSION = 1;

/** 6 months: well inside the 13-month ceiling the CNIL recommends. */
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 182;

const MAX_AGE_MS = CONSENT_MAX_AGE_SECONDS * 1000;
/** Tolerates small clock skew between devices without accepting far-future stamps. */
const FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;

const ConsentSchema = z.object({
  v: z.number().int(),
  analytics: z.boolean(),
  ts: z.number().int().nonnegative(),
});

export type ConsentState = z.infer<typeof ConsentSchema>;

export function createConsent(analytics: boolean, now: number = Date.now()): ConsentState {
  return { v: CONSENT_VERSION, analytics, ts: Math.floor(now) };
}

export function serializeConsent(state: ConsentState): string {
  return encodeURIComponent(JSON.stringify(state));
}

/**
 * Raw cookie value → consent, or null when the visitor must be asked (missing,
 * malformed, tampered, outdated version, expired or future-dated). Never throws.
 */
export function parseConsent(
  raw: string | null | undefined,
  now: number = Date.now()
): ConsentState | null {
  if (!raw) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
  const parsed = ConsentSchema.safeParse(decoded);
  if (!parsed.success) return null;
  const consent = parsed.data;
  if (consent.v !== CONSENT_VERSION) return null;
  if (consent.ts > now + FUTURE_SKEW_MS) return null;
  if (now - consent.ts > MAX_AGE_MS) return null;
  return consent;
}

/** Full `document.cookie` assignment string for a consent choice. */
export function buildConsentCookie(state: ConsentState, options: { secure: boolean }): string {
  const parts = [
    `${CONSENT_COOKIE_NAME}=${serializeConsent(state)}`,
    "Path=/",
    `Max-Age=${CONSENT_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
  ];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

/** Extracts one cookie's raw value from a `Cookie` header / `document.cookie` string. */
export function readCookieValue(cookieString: string, name: string): string | null {
  for (const part of cookieString.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/** Audience measurement (PostHog) runs only on an explicit, current "yes". */
export function shouldRunAnalytics(consent: ConsentState | null): boolean {
  return consent?.analytics === true;
}

/** No valid choice on record → show the banner. */
export function needsConsentPrompt(consent: ConsentState | null): boolean {
  return consent === null;
}
