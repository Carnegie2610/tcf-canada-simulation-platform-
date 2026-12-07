// Chatbot (RAG) settings. Models are OpenAI ("ChatGPT"), as decided for the
// project; the API key is the same OPENAI_API_KEY used by src/lib/ai/providers.ts.

export const CHATBOT_CONFIG = {
  chatModel: "gpt-4o-mini",
  embeddingModel: "text-embedding-3-small",
  /** Must match vector(1536) in the 20240045000000_chatbot_rag migration. */
  embeddingDimensions: 1536,
  /** Documents retrieved per question. */
  matchCount: 5,
  /**
   * Minimum cosine similarity for a document to count as relevant. With
   * text-embedding-3-small, on-topic French questions typically score 0.35–0.7
   * against the right chunk and unrelated ones stay below ~0.25. Tune with the
   * "Questions" tab (top similarity is logged) — override via CHATBOT_MIN_SIMILARITY.
   */
  minSimilarity: 0.3,
  temperature: 0.2,
  maxOutputTokens: 500,
  chatTimeoutMs: 20_000,
  embeddingTimeoutMs: 10_000,
  /** Inputs per embeddings request when syncing the knowledge base. */
  embeddingBatchSize: 64,
} as const;

export const CHATBOT_LIMITS = {
  messageMin: 2,
  messageMax: 500,
  historyMaxTurns: 6,
  historyContentMax: 1000,
  answerMax: 2000,
  documentTitleMax: 200,
  documentContentMax: 4000,
} as const;

/** Rate limits for POST /api/chatbot (in-memory, see rateLimit.ts caveat). */
export const CHATBOT_RATE_LIMITS = {
  perIpPerMinute: 15,
  perIpPerDay: 100,
  perUserPerMinute: 15,
  perUserPerDay: 100,
} as const;

export function resolveMinSimilarity(raw: string | undefined = process.env.CHATBOT_MIN_SIMILARITY): number {
  const parsed = raw === undefined ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 && parsed < 1 ? parsed : CHATBOT_CONFIG.minSimilarity;
}

/**
 * Internal pages the chatbot may point to (rendered as a button under the
 * answer). The model can only pick from this list — the JSON schema enum
 * enforces it, so it cannot produce an arbitrary/external link.
 */
export const CHATBOT_LINKS = {
  "/inscription": "Créer mon compte",
  "/login": "Se connecter",
  "/#tarifs": "Voir les tarifs",
  "/expression-ecrite": "Guide : expression écrite",
  "/expression-orale": "Guide : expression orale",
  "/comprehension-ecrite": "Guide : compréhension écrite",
  "/comprehension-orale": "Guide : compréhension orale",
  "/cookies": "Politique de cookies",
  "/confidentialite": "Confidentialité",
  "/dashboard": "Mon tableau de bord",
  "/dashboard/combinations": "Simulations d'expression écrite",
  "/dashboard/expression-orale": "Simulations d'expression orale",
  "/dashboard/history": "Mon historique",
  "/dashboard/billing": "Mon abonnement",
  "/dashboard/library": "Ressources",
  "/dashboard/tickets": "Support",
  "/dashboard/suggestions": "Vos suggestions",
} as const;

export type ChatbotLinkPath = keyof typeof CHATBOT_LINKS;

export const CHATBOT_LINK_PATHS = Object.keys(CHATBOT_LINKS) as [ChatbotLinkPath, ...ChatbotLinkPath[]];

/** Shown when nothing relevant is found, or when OpenAI fails. */
export const CHATBOT_FALLBACK_ANSWER =
  "Je n'ai pas trouvé de réponse fiable à cette question dans mes informations. " +
  "Le plus simple est d'écrire directement à un conseiller sur WhatsApp : il vous répondra rapidement.";

export const CHATBOT_RATE_LIMITED_ANSWER =
  "Vous avez envoyé beaucoup de messages en peu de temps. Merci de patienter un instant, " +
  "ou contactez un conseiller sur WhatsApp.";

export const CHATBOT_SUGGESTED_QUESTIONS: readonly string[] = [
  "Quel forfait choisir ?",
  "Différence TEF / TCF ?",
  "Comment fonctionne la correction IA ?",
  "Comment réserver un coaching ?",
];
