import type { Instrumentation } from "next";

/**
 * Files every uncaught server error (Route Handlers, Server Components, Server
 * Actions) as an error ticket. Handled 5xx responses from Route Handlers are
 * filed separately by withErrorReporting(); a thrown error only reaches here,
 * so nothing is counted twice.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  // The ticket writer uses node:crypto and the service-role client.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const { reportError, describeThrown, resolveUserIdFromCookieHeader } = await import(
      "@/lib/logging/reportError"
    );
    const { message, stack } = describeThrown(err);
    const digest =
      err && typeof err === "object" && "digest" in err && typeof err.digest === "string"
        ? err.digest
        : null;

    await reportError({
      source: context.routeType === "route" ? "api" : "server_render",
      // routePath is the file-system route ("/dashboard/exams/[id]"), so one
      // bug on a dynamic page groups into one ticket.
      route: context.routePath,
      message,
      stack,
      userId: await resolveUserIdFromCookieHeader(request.headers.cookie),
      context: {
        method: request.method,
        path: request.path.split("?")[0] ?? request.path,
        route_type: context.routeType,
        render_source: context.renderSource ?? null,
        digest,
      },
    });
  } catch (reportErr) {
    console.error("[onRequestError] failed to file error:", reportErr);
  }
};
