import { reportClientError } from "@/lib/logging/clientReporter";

// Runs in the browser before hydration (Next.js instrumentation-client), so
// errors thrown while the page boots are captured too. Errors caught by an
// error.tsx boundary are reported by that boundary instead (React does not
// re-throw them to window).
try {
  window.addEventListener("error", (event: ErrorEvent) => {
    reportClientError({
      error: event.error ?? event.message,
      kind: "error",
      sourceUrl: event.filename || null,
    });
  });

  window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    reportClientError({ error: event.reason, kind: "unhandledrejection" });
  });
} catch {
  // instrumentation must never break page start-up
}
