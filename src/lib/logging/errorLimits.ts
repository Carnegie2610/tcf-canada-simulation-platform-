// Field limits for error reports — mirrored by the left(...) truncation in
// report_error(). Kept free of zod so the browser reporter, which loads before
// hydration (instrumentation-client.ts), stays tiny.
export const ERROR_LIMITS = {
  message: 2000,
  stack: 8000,
  route: 500,
  digest: 100,
  userAgent: 300,
  /** Raw body size accepted by POST /api/errors/report. */
  bodyBytes: 16_000,
} as const;
