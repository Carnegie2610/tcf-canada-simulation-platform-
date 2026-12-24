import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fingerprintError } from "./fingerprint";
import { clip, ERROR_LIMITS, type ErrorSource, type JsonValue } from "./errorTickets";

// SERVER ONLY — uses the service-role key. Never import from a client component.

export interface ReportErrorInput {
  source: ErrorSource;
  route: string | null;
  message: string;
  stack?: string | null;
  userId?: string | null;
  context?: Record<string, JsonValue>;
}

/** Normalizes anything that was thrown into a message + stack pair. */
export function describeThrown(err: unknown): { message: string; stack: string | null } {
  if (err instanceof Error) {
    return { message: err.message || err.name || "Error", stack: err.stack ?? null };
  }
  if (typeof err === "string") return { message: err, stack: null };
  try {
    return { message: JSON.stringify(err) ?? String(err), stack: null };
  } catch {
    return { message: String(err), stack: null };
  }
}

/**
 * Files an error as a ticket (grouped by fingerprint, see report_error() in
 * the 20240042000000 migration). Never throws: a failure to log must not turn
 * into a second failure for the user.
 */
export async function reportError(input: ReportErrorInput): Promise<void> {
  try {
    // A developer's own machine must not file tickets on the shared board.
    if (process.env.NODE_ENV === "development") {
      console.error(`[reportError] not filed in development (${input.route ?? "-"}):`, input.message);
      return;
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error("[reportError] Supabase env missing — error not filed:", input.message);
      return;
    }

    const message = clip(input.message, ERROR_LIMITS.message) ?? "(sans message)";
    const route = clip(input.route, ERROR_LIMITS.route);

    const admin = createSupabaseAdminClient();
    const { error } = await admin.rpc("report_error", {
      p_fingerprint: fingerprintError(input.source, route, message),
      p_source: input.source,
      p_route: route,
      p_message: message,
      p_stack: clip(input.stack, ERROR_LIMITS.stack),
      p_user_id: input.userId ?? null,
      p_context: input.context ?? {},
    });

    if (error) console.error("[reportError] RPC failed:", error.message);
  } catch (err) {
    console.error("[reportError] failed to file error:", err);
  }
}

/**
 * Resolves the signed-in user from a raw Cookie header (used where Next's
 * cookies() store is not available, e.g. instrumentation's onRequestError).
 * The token is verified with Supabase Auth, so a forged cookie yields null.
 */
export async function resolveUserIdFromCookieHeader(
  cookieHeader: string | string[] | undefined | null
): Promise<string | null> {
  try {
    const header = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : cookieHeader;
    if (!header || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return null;
    }
    const cookies = parseCookieHeader(header).map((c) => ({ name: c.name, value: c.value ?? "" }));
    if (!cookies.some((c) => c.name.startsWith("sb-"))) return null;

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll: () => cookies,
          setAll: () => {
            // read-only: we only need to know who the user is
          },
        },
      }
    );
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}
