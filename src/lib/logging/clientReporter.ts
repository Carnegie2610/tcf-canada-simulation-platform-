import { ERROR_LIMITS } from "./errorLimits";
import type { ClientErrorReport } from "./errorTickets";

// Browser-side half of error reporting. Safe to import from client components.

const REPORT_ENDPOINT = "/api/errors/report";

/** Noise that is not a bug in our code: extensions, benign browser warnings, opaque cross-origin errors. */
const IGNORED_MESSAGE_PATTERNS: readonly RegExp[] = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Non-Error promise rejection captured/i,
  /AbortError/i,
  /The operation was aborted/i,
];
const IGNORED_SOURCE_PREFIXES = ["chrome-extension://", "moz-extension://", "safari-extension://", "safari-web-extension://"];

export function shouldIgnoreClientError(message: string, sourceUrl?: string | null): boolean {
  if (!message.trim()) return true;
  if (sourceUrl && IGNORED_SOURCE_PREFIXES.some((p) => sourceUrl.startsWith(p))) return true;
  return IGNORED_MESSAGE_PATTERNS.some((re) => re.test(message));
}

/**
 * Deduper/throttle: the same message on the same route is sent at most once
 * per `windowMs`, and at most `maxPerPage` reports leave one page load — an
 * error thrown in a render loop must not flood the endpoint.
 */
export function createClientErrorDeduper({
  windowMs = 60_000,
  maxPerPage = 20,
}: { windowMs?: number; maxPerPage?: number } = {}) {
  const lastSent = new Map<string, number>();
  let sentCount = 0;

  return function shouldSend(key: string, now: number = Date.now()): boolean {
    if (sentCount >= maxPerPage) return false;
    const previous = lastSent.get(key);
    if (previous !== undefined && now - previous < windowMs) return false;
    lastSent.set(key, now);
    sentCount += 1;
    return true;
  };
}

const shouldSend = createClientErrorDeduper();

/** Builds a size-safe payload (the API rejects oversized fields). */
export function buildClientErrorReport(input: {
  message: string;
  stack?: string | null;
  route: string;
  kind: ClientErrorReport["kind"];
  digest?: string | null;
}): ClientErrorReport {
  return {
    message: input.message.trim().slice(0, ERROR_LIMITS.message) || "(sans message)",
    stack: input.stack ? input.stack.slice(0, ERROR_LIMITS.stack) : undefined,
    route: (input.route.split(/[?#]/)[0] || "/").slice(0, ERROR_LIMITS.route),
    kind: input.kind,
    digest: input.digest ? input.digest.slice(0, ERROR_LIMITS.digest) : undefined,
  };
}

/** Sends a browser error to the ticket system. Never throws. */
export function reportClientError(input: {
  error: unknown;
  kind: ClientErrorReport["kind"];
  digest?: string | null;
  sourceUrl?: string | null;
}): void {
  try {
    if (typeof window === "undefined") return;

    const message =
      input.error instanceof Error
        ? input.error.message || input.error.name
        : typeof input.error === "string"
          ? input.error
          : String(input.error);
    const stack = input.error instanceof Error ? input.error.stack ?? null : null;

    if (shouldIgnoreClientError(message, input.sourceUrl)) return;

    const report = buildClientErrorReport({
      message,
      stack,
      route: window.location.pathname,
      kind: input.kind,
      digest: input.digest,
    });
    if (!shouldSend(`${report.route}|${report.message}`)) return;

    void fetch(REPORT_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => {
      // reporting is best-effort
    });
  } catch {
    // never let error reporting itself break the page
  }
}
