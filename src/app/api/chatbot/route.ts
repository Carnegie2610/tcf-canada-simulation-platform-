import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { clientIpFromHeaders } from "@/lib/logging/rateLimit";
import { answerQuestion } from "@/lib/chatbot/answer";
import { logChatbotQuestion } from "@/lib/chatbot/questionLog";
import { createChatRateLimiter } from "@/lib/chatbot/rateLimit";
import { CHATBOT_LINKS, CHATBOT_RATE_LIMITED_ANSWER } from "@/lib/chatbot/config";
import { ChatRequestSchema, type ChatResponseBody } from "@/lib/chatbot/schemas";

// Public endpoint (visitors and students). Embedding + gpt-4o-mini usually take
// 1–4 s; the OpenAI calls have their own timeouts (config.ts), this is headroom.
export const maxDuration = 30;

const MAX_BODY_BYTES = 16 * 1024;

// Module-level so counts survive across requests on the same instance.
const limiter = createChatRateLimiter();

async function POSTHandler(request: NextRequest) {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ error: "Unreadable body" }, { status: 400 });
  }
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid message" }, { status: 400 });
  }

  // The user is taken from the verified session only — never from the body.
  let userId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    // anonymous visitor or auth outage: answer anyway
  }

  const rate = limiter.check({ ip: clientIpFromHeaders(request.headers), userId });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many messages", answer: CHATBOT_RATE_LIMITED_ANSWER },
      { status: 429, headers: { "retry-after": "60" } }
    );
  }

  const result = await answerQuestion(parsed.data, userId);
  const logged = await logChatbotQuestion({ question: parsed.data.message, result, userId });

  const response: ChatResponseBody = {
    answer: result.answer,
    outcome: result.outcome,
    suggestWhatsapp: result.suggestWhatsapp,
    suggestedLink: result.suggestedLink
      ? { href: result.suggestedLink, label: CHATBOT_LINKS[result.suggestedLink] }
      : null,
    questionId: logged?.questionId ?? null,
    feedbackToken: logged?.feedbackToken ?? null,
  };
  return NextResponse.json(response, { headers: { "cache-control": "no-store" } });
}

export const POST = withErrorReporting(POSTHandler);
