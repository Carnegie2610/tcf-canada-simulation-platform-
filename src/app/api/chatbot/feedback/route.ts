import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { clientIpFromHeaders, createRateLimiter } from "@/lib/logging/rateLimit";
import { ChatFeedbackSchema } from "@/lib/chatbot/schemas";
import { feedbackTokenMatches } from "@/lib/chatbot/questionLog";

// 👍/👎 on a chatbot answer. The asker proves ownership with the random token
// returned alongside the answer (only its hash is stored) — so a visitor can
// rate only their own questions, with or without an account.

const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

async function PATCHHandler(request: NextRequest) {
  if (!limiter.check(clientIpFromHeaders(request.headers))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = ChatFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });
  }
  const { questionId, token, value } = parsed.data;

  const admin = createSupabaseAdminClient();
  const { data: row, error: readError } = await admin
    .from("chatbot_questions")
    .select("id, feedback_token_hash")
    .eq("id", questionId)
    .maybeSingle();
  if (readError) return NextResponse.json({ error: "Feedback unavailable" }, { status: 500 });

  // Same 404 for "no such question" and "not yours": no ownership oracle.
  const storedHash = (row as { feedback_token_hash?: unknown } | null)?.feedback_token_hash;
  if (typeof storedHash !== "string" || !feedbackTokenMatches(token, storedHash)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { error: updateError } = await admin
    .from("chatbot_questions")
    .update({ feedback: value })
    .eq("id", questionId);
  if (updateError) return NextResponse.json({ error: "Feedback unavailable" }, { status: 500 });

  return new NextResponse(null, { status: 204 });
}

export const PATCH = withErrorReporting(PATCHHandler);
