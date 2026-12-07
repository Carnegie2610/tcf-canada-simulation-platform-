import posthog from "posthog-js";
import { clearAnalyticsStorage, getBrowserConsent } from "@/lib/consent/browser";
import { shouldRunAnalytics } from "@/lib/consent/consent";

let initPromise: Promise<typeof posthog | null> | null = null;
/** True after a revoke in this page; the next consented init opts back in. */
let optedOutThisPage = false;

/**
 * POSTHOG_KEY/POSTHOG_HOST are deliberately not NEXT_PUBLIC_-prefixed, so
 * Next.js won't inline them into the client bundle — this fetches them from
 * a small server route instead. The value still reaches the browser either
 * way (client-side PostHog can't work otherwise), so this is a naming choice,
 * not a security boundary.
 *
 * Consent gate: without a current "yes" to audience measurement (cookie
 * banner), PostHog is never initialised — no cookie, no storage, no network
 * call — and this resolves to null, which turns `capture`/`identify` into
 * no-ops. The "no" answer is NOT cached, so accepting later starts it.
 *
 * Cached in a module-level promise so repeated calls (e.g. once per pageview
 * from the provider) reuse the same in-flight/completed fetch + init rather
 * than re-fetching config or calling posthog.init() more than once.
 */
export function initPostHog(): Promise<typeof posthog | null> {
  if (!shouldRunAnalytics(getBrowserConsent())) return Promise.resolve(null);

  if (!initPromise) {
    initPromise = fetch("/api/posthog-config")
      .then((res) => res.json())
      .then((config: { key: string | null; host: string }) => {
        if (!config.key) return null; // Not configured — no-op.
        posthog.init(config.key, {
          api_host: config.host,
          capture_pageview: false,
          person_profiles: "identified_only",
          session_recording: {},
        });
        // A refusal recorded on an earlier visit persists in PostHog's own
        // opt-out flag; the visitor has now said yes, so lift it.
        if (posthog.has_opted_out_capturing()) {
          posthog.opt_in_capturing({ captureEventName: false });
        }
        return posthog;
      })
      .catch(() => null);
  } else if (optedOutThisPage) {
    optedOutThisPage = false;
    void initPromise.then((client) => client?.opt_in_capturing({ captureEventName: false }));
  }
  return initPromise;
}

/**
 * Consent withdrawn (or never given): stop capturing and wipe PostHog's
 * cookies/storage. Safe to call when PostHog was never started.
 */
export function disablePostHog(): void {
  if (initPromise) {
    optedOutThisPage = true;
    void initPromise.then((client) => {
      if (client) {
        client.stopSessionRecording();
        client.opt_out_capturing();
      }
      clearAnalyticsStorage();
    });
    return;
  }
  clearAnalyticsStorage();
}

/** Fire-and-forget capture — waits for init (queued if it hasn't finished
 * yet) without making every call site deal with the async dance itself.
 * A no-op without analytics consent. */
export function capture(event: string, properties?: Record<string, unknown>) {
  void initPostHog().then((client) => client?.capture(event, properties));
}

/** Same idea as `capture`, for tagging the current visitor as a known person. */
export function identify(id: string, properties?: Record<string, unknown>) {
  void initPostHog().then((client) => client?.identify(id, properties));
}

export { posthog };
