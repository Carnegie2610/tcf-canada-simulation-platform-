import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClientErrorReportSchema, ERROR_LIMITS, clip } from "@/lib/logging/errorTickets";
import { reportError } from "@/lib/logging/reportError";
import { clientIpFromHeaders, createRateLimiter } from "@/lib/logging/rateLimit";

// Public endpoint: browsers post their uncaught errors here (see
// src/lib/logging/clientReporter.ts). Anyone can call it, so every field is
// validated and size-capped, calls are rate-limited per IP, and the user is
// taken from the verified session — never from the request body.

// In-memory, per serverless instance — see the caveat in rateLimit.ts.
const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 });

export async function POST(request: NextRequest) {
  if (!limiter.check(clientIpFromHeaders(request.headers))) {
    return NextResponse.json({ error: "Too many reports" }, { status: 429 });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > ERROR_LIMITS.bodyBytes) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ error: "Unreadable body" }, { status: 400 });
  }
  if (raw.length > ERROR_LIMITS.bodyBytes) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = ClientErrorReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid report" }, { status: 400 });
  }

  let userId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    // anonymous visitor or auth outage — still file the error
  }

  const report = parsed.data;
  await reportError({
    source: "client",
    route: report.route,
    message: report.message,
    stack: report.stack ?? null,
    userId,
    context: {
      kind: report.kind,
      digest: report.digest ?? null,
      user_agent: clip(request.headers.get("user-agent"), ERROR_LIMITS.userAgent),
    },
  });

  return new NextResponse(null, { status: 204 });
}
