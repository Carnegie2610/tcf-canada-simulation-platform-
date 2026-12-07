import { z } from "zod";
import type { StructuredOutput } from "@/lib/ai/providers";
import { CHATBOT_CONFIG } from "./config";

// SERVER ONLY. Direct OpenAI calls for the chatbot, using the same OPENAI_API_KEY
// as src/lib/ai/providers.ts. callAI() isn't reused on purpose: it falls back to
// other providers (Gemini/Groq/Anthropic), can't take a conversation history,
// and allows 16k output tokens — the chatbot must stay on ChatGPT, short and cheap.

export class ChatbotAiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatbotAiError";
  }
}

function requireKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new ChatbotAiError("openai_key_not_configured");
  return key;
}

const EmbeddingResponseSchema = z.object({
  data: z
    .array(
      z.object({
        index: z.number().int().min(0),
        embedding: z.array(z.number()).length(CHATBOT_CONFIG.embeddingDimensions),
      })
    )
    .min(1),
});

/** Embeds texts in one request; result order matches the input order. */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { authorization: `Bearer ${requireKey()}`, "content-type": "application/json" },
    body: JSON.stringify({ model: CHATBOT_CONFIG.embeddingModel, input: texts }),
    signal: AbortSignal.timeout(CHATBOT_CONFIG.embeddingTimeoutMs),
  });
  if (!res.ok) throw new ChatbotAiError(`openai_embeddings_failed:${res.status}`);

  const parsed = EmbeddingResponseSchema.safeParse(await res.json());
  if (!parsed.success || parsed.data.data.length !== texts.length) {
    throw new ChatbotAiError("openai_embeddings_invalid_response");
  }
  const out: number[][] = new Array<number[]>(texts.length);
  for (const item of parsed.data.data) {
    if (item.index >= texts.length) throw new ChatbotAiError("openai_embeddings_invalid_response");
    out[item.index] = item.embedding;
  }
  if (out.some((e) => e === undefined)) throw new ChatbotAiError("openai_embeddings_invalid_response");
  return out;
}

/** Embeds any number of texts in batches (knowledge-base sync). */
export async function embedInBatches(texts: string[], batchSize: number = CHATBOT_CONFIG.embeddingBatchSize) {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    out.push(...(await embedTexts(texts.slice(i, i + batchSize))));
  }
  return out;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const ChatCompletionResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullable().optional(),
        message: z.object({
          content: z.string().nullable().optional(),
          refusal: z.string().nullable().optional(),
        }),
      })
    )
    .min(1),
});

/**
 * One chat completion in Structured Outputs strict mode. Returns the raw JSON
 * text — the caller validates it with Zod before using it.
 */
export async function completeStructuredChat(
  messages: ChatMessage[],
  structuredOutput: StructuredOutput
): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${requireKey()}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: CHATBOT_CONFIG.chatModel,
      messages,
      temperature: CHATBOT_CONFIG.temperature,
      max_tokens: CHATBOT_CONFIG.maxOutputTokens,
      response_format: {
        type: "json_schema",
        json_schema: { name: structuredOutput.name, strict: true, schema: structuredOutput.schema },
      },
    }),
    signal: AbortSignal.timeout(CHATBOT_CONFIG.chatTimeoutMs),
  });
  if (!res.ok) throw new ChatbotAiError(`openai_chat_failed:${res.status}`);

  const parsed = ChatCompletionResponseSchema.safeParse(await res.json());
  if (!parsed.success) throw new ChatbotAiError("openai_chat_invalid_response");
  const choice = parsed.data.choices[0];
  if (choice.message.refusal) throw new ChatbotAiError("openai_chat_refusal");
  if (choice.finish_reason === "length") throw new ChatbotAiError("openai_chat_truncated");
  const text = choice.message.content;
  if (!text) throw new ChatbotAiError("openai_chat_empty_response");
  return text;
}
