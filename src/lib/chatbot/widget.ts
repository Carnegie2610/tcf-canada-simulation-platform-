import { z } from "zod";
import { CHATBOT_LIMITS, CHATBOT_LINK_PATHS } from "./config";
import type { ChatHistoryTurn } from "./schemas";

// Client-safe helpers for the chatbot widget (no server imports here).

/** sessionStorage key — essential storage, no cookie (see /cookies). */
export const CHATBOT_STORAGE_KEY = "o4c2_chatbot_v1";
export const CHATBOT_MAX_STORED_MESSAGES = 40;

/**
 * The widget is hidden during timed exams so it can't distract (or help)
 * mid-simulation, and in the admin console.
 */
export function isChatbotHiddenOnPath(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === "/arena" || pathname.startsWith("/arena/")) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
  if (pathname.startsWith("/dashboard/expression-orale/attempt/")) return true;
  // /dashboard/exams is the list; /dashboard/exams/<id> is the timed editor.
  if (/^\/dashboard\/exams\/[^/]+/.test(pathname)) return true;
  return false;
}

export const UiMessageSchema = z.object({
  id: z.string().min(1).max(64),
  role: z.enum(["user", "assistant"]),
  content: z.string().max(4000),
  /** Assistant messages that are local errors/limits are not sent back as history. */
  local: z.boolean().optional(),
  questionId: z.string().uuid().nullable().optional(),
  feedbackToken: z.string().max(64).nullable().optional(),
  feedback: z.union([z.literal(1), z.literal(-1)]).nullable().optional(),
  suggestWhatsapp: z.boolean().optional(),
  suggestedLink: z
    .object({ href: z.enum(CHATBOT_LINK_PATHS), label: z.string().max(100) })
    .nullable()
    .optional(),
});

export type UiMessage = z.infer<typeof UiMessageSchema>;

/** Reads a stored conversation; anything malformed means "start fresh". */
export function parseStoredConversation(raw: string | null): UiMessage[] {
  if (!raw) return [];
  try {
    const parsed = z.array(UiMessageSchema).safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.slice(-CHATBOT_MAX_STORED_MESSAGES) : [];
  } catch {
    return [];
  }
}

const ChatResponseSchema = z.object({
  answer: z.string().min(1).max(4000),
  outcome: z.enum(["answered", "off_topic", "no_match", "error"]),
  suggestWhatsapp: z.boolean(),
  suggestedLink: z.object({ href: z.enum(CHATBOT_LINK_PATHS), label: z.string().max(100) }).nullable(),
  questionId: z.string().uuid().nullable(),
  feedbackToken: z.string().max(64).nullable(),
});

/** Turns a POST /api/chatbot response into a message; null if it's not a valid answer. */
export function toAssistantMessage(body: unknown, id: string): UiMessage | null {
  const parsed = ChatResponseSchema.safeParse(body);
  if (!parsed.success) return null;
  const data = parsed.data;
  return {
    id,
    role: "assistant",
    content: data.answer,
    questionId: data.questionId,
    feedbackToken: data.feedbackToken,
    feedback: null,
    suggestWhatsapp: data.suggestWhatsapp,
    suggestedLink: data.suggestedLink,
  };
}

/** The last turns sent as context with a new question (server re-validates). */
export function buildRequestHistory(messages: UiMessage[]): ChatHistoryTurn[] {
  return messages
    .filter((m) => !m.local && m.content.trim().length > 0)
    .slice(-CHATBOT_LIMITS.historyMaxTurns)
    .map((m) => ({ role: m.role, content: m.content.slice(0, CHATBOT_LIMITS.historyContentMax) }));
}
