import type { ChatbotDocumentSource, ChatbotQuestionFilter, ChatOutcome } from "./schemas";

// Shapes shared by the admin API (/api/admin/chatbot/*) and the admin page.

/** Never select `embedding` for listings: 1536 floats per row. */
export const CHATBOT_DOCUMENT_COLUMNS = "id, seed_key, title, content, source, is_active, created_at, updated_at";

export const CHATBOT_QUESTION_COLUMNS =
  "id, question, answer, outcome, in_scope, top_similarity, feedback, user_id, created_at";

export const CHATBOT_QUESTIONS_PAGE_SIZE = 20;

export interface ChatbotDocumentRow {
  id: string;
  seed_key: string | null;
  title: string;
  content: string;
  source: ChatbotDocumentSource;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatbotQuestionRow {
  id: string;
  question: string;
  answer: string;
  outcome: ChatOutcome;
  in_scope: boolean;
  top_similarity: number | null;
  feedback: -1 | 1 | null;
  user_id: string | null;
  created_at: string;
}

export interface ChatbotWeeklyStats {
  total: number;
  answered: number;
  positive: number;
  negative: number;
}

export interface ChatbotStatsView {
  total: number;
  /** % of this week's questions that got a real answer (outcome "answered"); null when none. */
  answeredRate: number | null;
  /** % of rated answers that got 👍; null when nothing was rated. */
  positiveRate: number | null;
  rated: number;
}

export function computeChatbotStats(s: ChatbotWeeklyStats): ChatbotStatsView {
  const rated = s.positive + s.negative;
  return {
    total: s.total,
    answeredRate: s.total > 0 ? Math.round((s.answered / s.total) * 100) : null,
    positiveRate: rated > 0 ? Math.round((s.positive / rated) * 100) : null,
    rated,
  };
}

export const QUESTION_FILTER_LABELS: Record<ChatbotQuestionFilter, string> = {
  all: "Toutes",
  off_topic: "Hors sujet",
  unanswered: "Sans réponse",
  negative: "👎",
};

export const OUTCOME_LABELS: Record<ChatOutcome, string> = {
  answered: "Répondu",
  off_topic: "Hors sujet",
  no_match: "Sans réponse",
  error: "Erreur",
};

export const SOURCE_LABELS: Record<ChatbotDocumentSource, string> = {
  faq: "FAQ",
  pricing: "Tarifs",
  coaching: "Coaching",
  exam: "Examen",
  platform: "Plateforme",
  custom: "Personnalisé",
};
