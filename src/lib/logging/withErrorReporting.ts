import { reportError, resolveUserIdFromCookieHeader } from "./reportError";

/**
 * Wraps a Route Handler so that a handled 5xx response (the common
 * `return NextResponse.json({ error }, { status: 500 })` pattern) is filed as
 * an error ticket too. Thrown errors are NOT caught here — they propagate to
 * `onRequestError` in src/instrumentation.ts, which files them once.
 *
 * The handler's own signature is preserved, so Next's route type checks still apply.
 */
export function withErrorReporting<A extends unknown[]>(
  handler: (...args: A) => Promise<Response> | Response
): (...args: A) => Promise<Response> {
  return async (...args: A): Promise<Response> => {
    const response = await handler(...args);
    if (response.status < 500) return response;

    const request = args.find((a): a is Request => a instanceof Request);
    try {
      await reportError({
        source: "api",
        route: request ? new URL(request.url).pathname : null,
        message: await extractErrorMessage(response),
        userId: request ? await resolveUserIdFromCookieHeader(request.headers.get("cookie")) : null,
        context: {
          method: request?.method ?? "unknown",
          status: response.status,
          handled: true,
        },
      });
    } catch {
      // reportError never throws; belt and braces
    }
    return response;
  };
}

/** Reads `{ error: string | { message } }` from a JSON error response without consuming the original body. */
export async function extractErrorMessage(response: Response): Promise<string> {
  const fallback = `HTTP ${response.status}`;
  try {
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) return fallback;
    const body: unknown = await response.clone().json();
    if (body && typeof body === "object" && "error" in body) {
      const err = (body as { error: unknown }).error;
      if (typeof err === "string" && err.trim()) return `HTTP ${response.status}: ${err}`;
      if (err && typeof err === "object") return `HTTP ${response.status}: ${JSON.stringify(err).slice(0, 500)}`;
    }
    return fallback;
  } catch {
    return fallback;
  }
}
