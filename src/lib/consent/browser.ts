import {
  CONSENT_COOKIE_NAME,
  buildConsentCookie,
  createConsent,
  parseConsent,
  readCookieValue,
  type ConsentState,
} from "./consent";

// Browser-only helpers. Every function is safe to call during SSR (returns
// the "no consent" answer) so callers don't need their own window checks.

export const CONSENT_CHANGE_EVENT = "o4c2:consent-change";
export const OPEN_CONSENT_PANEL_EVENT = "o4c2:open-consent-panel";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

export function readBrowserConsentRaw(): string | null {
  if (!isBrowser()) return null;
  return readCookieValue(document.cookie, CONSENT_COOKIE_NAME);
}

export function getBrowserConsent(): ConsentState | null {
  return parseConsent(readBrowserConsentRaw());
}

/** Persists the visitor's choice and notifies listeners (PostHog gate, banner). */
export function saveBrowserConsent(analytics: boolean): ConsentState {
  const state = createConsent(analytics);
  if (isBrowser()) {
    document.cookie = buildConsentCookie(state, { secure: window.location.protocol === "https:" });
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
  }
  return state;
}

export function subscribeToConsent(onChange: () => void): () => void {
  if (!isBrowser()) return () => {};
  window.addEventListener(CONSENT_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_CHANGE_EVENT, onChange);
}

/** Reopens the preferences panel (footer "Gérer les cookies", /cookies page). */
export function openConsentPanel(): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new Event(OPEN_CONSENT_PANEL_EVENT));
}

/** Removes PostHog's first-party cookies and storage entries (`ph_*`). */
export function clearAnalyticsStorage(): void {
  if (!isBrowser()) return;

  const names = document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter((name) => name.startsWith("ph_"));

  // PostHog sets its cookie on the registrable domain (cross-subdomain), so
  // expire it on the bare host and on every parent domain.
  const host = window.location.hostname;
  const labels = host.split(".");
  const domains: (string | null)[] = [null];
  for (let i = 0; i < labels.length - 1; i++) domains.push(`.${labels.slice(i).join(".")}`);

  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Path=/; Max-Age=0${domain ? `; Domain=${domain}` : ""}`;
    }
  }

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const keys: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        // Keep `__ph_opt_in_out_*`: it records the refusal itself.
        if (key && key.startsWith("ph_")) keys.push(key);
      }
      keys.forEach((key) => storage.removeItem(key));
    } catch {
      // Storage can be disabled (private mode); nothing to clear then.
    }
  }
}
