import { z } from "zod";
import type { StructuredOutput } from "@/lib/ai/providers";
import { CHATBOT_LIMITS, CHATBOT_LINK_PATHS } from "./config";

// ── Public request (POST /api/chatbot) ──────────────────────────────────────

export const ChatHistoryTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(CHATBOT_LIMITS.historyContentMax),
});

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(CHATBOT_LIMITS.messageMin).max(CHATBOT_LIMITS.messageMax),
  history: z.array(ChatHistoryTurnSchema).max(CHATBOT_LIMITS.historyMaxTurns).default([]),
});

export type ChatHistoryTurn = z.infer<typeof ChatHistoryTurnSchema>;
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

// ── Model output (strict JSON schema + Zod re-validation) ───────────────────

export const ChatModelOutputSchema = z.object({
  answer: z.string().trim().min(1).max(CHATBOT_LIMITS.answerMax),
  in_scope: z.boolean(),
  suggest_whatsapp: z.boolean(),
  suggested_link: z.enum(CHATBOT_LINK_PATHS).nullable(),
});

export type ChatModelOutput = z.infer<typeof ChatModelOutputSchema>;

/** OpenAI Structured Outputs (strict) schema — mirrors ChatModelOutputSchema. */
export const CHAT_OUTPUT_STRUCTURED: StructuredOutput = {
  name: "chatbot_answer",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["answer", "in_scope", "suggest_whatsapp", "suggested_link"],
    properties: {
      answer: {
        type: "string",
        description: "Réponse en français, courte (2 à 6 phrases), fondée uniquement sur le contexte.",
      },
      in_scope: {
        type: "boolean",
        description:
          "true si la question concerne Objectif 4C2, ses forfaits/services ou la préparation au TEF/TCF Canada ET que le contexte permet d'y répondre.",
      },
      suggest_whatsapp: {
        type: "boolean",
        description: "true si un conseiller humain est la meilleure suite (réservation, paiement, cas particulier, info absente).",
      },
      suggested_link: {
        anyOf: [{ type: "string", enum: [...CHATBOT_LINK_PATHS] }, { type: "null" }],
        description: "Page interne utile pour la suite, ou null.",
      },
    },
  },
};

// ── Public response ──────────────────────────────────────────────────────────

export type ChatOutcome = "answered" | "off_topic" | "no_match" | "error";

export interface ChatResponseBody {
  answer: string;
  outcome: ChatOutcome;
  suggestWhatsapp: boolean;
  suggestedLink: { href: string; label: string } | null;
  /** Null when the question could not be logged (feedback then unavailable). */
  questionId: string | null;
  feedbackToken: string | null;
}

// ── Feedback (PATCH /api/chatbot/feedback) ──────────────────────────────────

export const ChatFeedbackSchema = z.object({
  questionId: z.string().uuid(),
  // base64url of 32 random bytes = 43 chars
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  value: z.union([z.literal(1), z.literal(-1)]),
});

export type ChatFeedback = z.infer<typeof ChatFeedbackSchema>;

// ── Admin: knowledge-base documents ─────────────────────────────────────────

export const ChatbotDocumentCreateSchema = z.object({
  title: z.string().trim().min(3).max(CHATBOT_LIMITS.documentTitleMax),
  content: z.string().trim().min(10).max(CHATBOT_LIMITS.documentContentMax),
});

export const ChatbotDocumentUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(CHATBOT_LIMITS.documentTitleMax).optional(),
    content: z.string().trim().min(10).max(CHATBOT_LIMITS.documentContentMax).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.title !== undefined || v.content !== undefined || v.isActive !== undefined, {
    message: "Nothing to update",
  });

export const CHATBOT_QUESTION_FILTERS = ["all", "off_topic", "unanswered", "negative"] as const;
export type ChatbotQuestionFilter = (typeof CHATBOT_QUESTION_FILTERS)[number];

export const ChatbotQuestionsQuerySchema = z.object({
  filter: z.enum(CHATBOT_QUESTION_FILTERS).default("all"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const CHATBOT_DOCUMENT_SOURCES = ["faq", "pricing", "coaching", "exam", "platform", "custom"] as const;
export type ChatbotDocumentSource = (typeof CHATBOT_DOCUMENT_SOURCES)[number];
