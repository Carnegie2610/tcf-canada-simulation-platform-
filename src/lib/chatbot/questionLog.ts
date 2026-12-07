import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AnswerResult } from "./answer";
import { CHATBOT_LIMITS } from "./config";

// SERVER ONLY. Every chatbot exchange is logged so admins can see unanswered /
// off-topic / disliked questions. Ownership of a question (for 👍/👎) is proved
// with a random token returned only to the asker; only its hash is stored, so
// anonymous visitors can rate without any cookie or account.

export function generateFeedbackToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashFeedbackToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Constant-time comparison of a presented token against a stored hash. */
export function feedbackTokenMatches(token: string, storedHash: string): boolean {
  const a = Buffer.from(hashFeedbackToken(token), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

export async function logChatbotQuestion(input: {
  question: string;
  result: AnswerResult;
  userId: string | null;
}): Promise<{ questionId: string; feedbackToken: string } | null> {
  try {
    const feedbackToken = generateFeedbackToken();
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("chatbot_questions")
      .insert({
        question: input.question.slice(0, CHATBOT_LIMITS.messageMax),
        answer: input.result.answer.slice(0, 4000),
        outcome: input.result.outcome,
        in_scope: input.result.inScope,
        matched_document_ids: input.result.matchedIds,
        top_similarity: input.result.topSimilarity,
        user_id: input.userId,
        feedback_token_hash: hashFeedbackToken(feedbackToken),
      })
      .select("id")
      .single();
    if (error || !data) {
      console.error("[chatbot] failed to log question:", error?.message);
      return null;
    }
    return { questionId: String((data as { id: unknown }).id), feedbackToken };
  } catch (err) {
    console.error("[chatbot] failed to log question:", err);
    return null;
  }
}
