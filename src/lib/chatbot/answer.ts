import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { describeThrown, reportError } from "@/lib/logging/reportError";
import { CHATBOT_CONFIG, CHATBOT_FALLBACK_ANSWER, resolveMinSimilarity, type ChatbotLinkPath } from "./config";
import { completeStructuredChat, embedTexts } from "./openai";
import { buildChatMessages, buildRetrievalQuery, type RetrievedDocument } from "./prompt";
import {
  CHAT_OUTPUT_STRUCTURED,
  ChatModelOutputSchema,
  type ChatOutcome,
  type ChatRequest,
} from "./schemas";

// SERVER ONLY — uses the service-role key for retrieval.

export interface AnswerResult {
  answer: string;
  outcome: ChatOutcome;
  inScope: boolean;
  suggestWhatsapp: boolean;
  suggestedLink: ChatbotLinkPath | null;
  matchedIds: string[];
  topSimilarity: number | null;
}

const MatchRowsSchema = z.array(
  z.object({
    id: z.string().uuid(),
    title: z.string(),
    content: z.string(),
    source: z.string(),
    similarity: z.number(),
  })
);

const ROUTE = "/api/chatbot";

function fallback(outcome: "no_match" | "error", docs: RetrievedDocument[] = []): AnswerResult {
  return {
    answer: CHATBOT_FALLBACK_ANSWER,
    outcome,
    inScope: false,
    suggestWhatsapp: true,
    suggestedLink: null,
    matchedIds: docs.map((d) => d.id),
    topSimilarity: docs[0]?.similarity ?? null,
  };
}

async function fail(stage: string, err: unknown, userId: string | null, docs: RetrievedDocument[] = []) {
  const { message, stack } = describeThrown(err);
  await reportError({
    source: "api",
    route: ROUTE,
    message: `chatbot_${stage}: ${message}`,
    stack,
    userId,
    context: { stage },
  });
  return fallback("error", docs);
}

export async function retrieveDocuments(embedding: number[]): Promise<RetrievedDocument[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("match_chatbot_documents", {
    query_embedding: embedding,
    match_count: CHATBOT_CONFIG.matchCount,
    min_similarity: resolveMinSimilarity(),
  });
  if (error) throw new Error(`match_chatbot_documents_failed: ${error.message}`);
  const rows = MatchRowsSchema.parse(data ?? []);
  return rows.sort((a, b) => b.similarity - a.similarity);
}

/**
 * Retrieval-augmented answer. Never throws: any failure becomes the fixed
 * fallback (pointing to WhatsApp) and an error ticket.
 *   embed question → top-k chunks above the similarity floor
 *   → none: fallback WITHOUT calling the chat model (no cost, no hallucination)
 *   → some: gpt-4o-mini, strict JSON schema, re-validated with Zod.
 */
export async function answerQuestion(request: ChatRequest, userId: string | null): Promise<AnswerResult> {
  let docs: RetrievedDocument[];
  try {
    const [embedding] = await embedTexts([buildRetrievalQuery(request)]);
    docs = await retrieveDocuments(embedding);
  } catch (err) {
    return fail("retrieval", err, userId);
  }

  if (docs.length === 0) return fallback("no_match");

  let raw: string;
  try {
    raw = await completeStructuredChat(buildChatMessages(request, docs), CHAT_OUTPUT_STRUCTURED);
  } catch (err) {
    return fail("completion", err, userId, docs);
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    return fail("invalid_json", err, userId, docs);
  }
  const parsed = ChatModelOutputSchema.safeParse(json);
  if (!parsed.success) {
    return fail("invalid_output", new Error(parsed.error.issues.map((i) => i.message).join("; ")), userId, docs);
  }

  const out = parsed.data;
  return {
    answer: out.answer,
    outcome: out.in_scope ? "answered" : "off_topic",
    inScope: out.in_scope,
    suggestWhatsapp: out.suggest_whatsapp,
    suggestedLink: out.in_scope ? out.suggested_link : null,
    matchedIds: docs.map((d) => d.id),
    topSimilarity: docs[0]?.similarity ?? null,
  };
}
