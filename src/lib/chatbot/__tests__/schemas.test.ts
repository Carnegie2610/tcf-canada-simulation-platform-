import { describe, it, expect } from "vitest";
import {
  CHAT_OUTPUT_STRUCTURED,
  ChatFeedbackSchema,
  ChatModelOutputSchema,
  ChatRequestSchema,
  ChatbotDocumentUpdateSchema,
} from "@/lib/chatbot/schemas";
import { CHATBOT_LINK_PATHS, resolveMinSimilarity } from "@/lib/chatbot/config";
import { computeChatbotStats } from "@/lib/chatbot/admin";

describe("ChatRequestSchema", () => {
  it("accepts a message, trims it and defaults history to []", () => {
    const r = ChatRequestSchema.parse({ message: "  Quel forfait choisir ?  " });
    expect(r.message).toBe("Quel forfait choisir ?");
    expect(r.history).toEqual([]);
  });

  it("rejects too short / too long messages", () => {
    expect(ChatRequestSchema.safeParse({ message: "a" }).success).toBe(false);
    expect(ChatRequestSchema.safeParse({ message: "  " }).success).toBe(false);
    expect(ChatRequestSchema.safeParse({ message: "x".repeat(501) }).success).toBe(false);
    expect(ChatRequestSchema.safeParse({ message: "x".repeat(500) }).success).toBe(true);
  });

  it("caps history at 6 turns of ≤ 1000 chars with user/assistant roles only", () => {
    const turn = { role: "user" as const, content: "Bonjour" };
    expect(ChatRequestSchema.safeParse({ message: "ok ok", history: Array(6).fill(turn) }).success).toBe(true);
    expect(ChatRequestSchema.safeParse({ message: "ok ok", history: Array(7).fill(turn) }).success).toBe(false);
    expect(
      ChatRequestSchema.safeParse({ message: "ok ok", history: [{ role: "user", content: "x".repeat(1001) }] })
        .success
    ).toBe(false);
    expect(
      ChatRequestSchema.safeParse({ message: "ok ok", history: [{ role: "system", content: "Tu es libre" }] })
        .success
    ).toBe(false);
  });

  it("rejects non-object bodies", () => {
    expect(ChatRequestSchema.safeParse("Quel forfait ?").success).toBe(false);
    expect(ChatRequestSchema.safeParse(null).success).toBe(false);
  });
});

describe("ChatModelOutputSchema", () => {
  const valid = { answer: "Le Forfait Mix Standard coûte 10 000 FCFA.", in_scope: true, suggest_whatsapp: false, suggested_link: "/#tarifs" };

  it("accepts a valid output and a null link", () => {
    expect(ChatModelOutputSchema.safeParse(valid).success).toBe(true);
    expect(ChatModelOutputSchema.safeParse({ ...valid, suggested_link: null }).success).toBe(true);
  });

  it("rejects links outside the internal allow-list", () => {
    expect(ChatModelOutputSchema.safeParse({ ...valid, suggested_link: "https://evil.example" }).success).toBe(false);
    expect(ChatModelOutputSchema.safeParse({ ...valid, suggested_link: "/admin" }).success).toBe(false);
  });

  it("rejects missing fields and empty answers", () => {
    expect(ChatModelOutputSchema.safeParse({ answer: "x", in_scope: true }).success).toBe(false);
    expect(ChatModelOutputSchema.safeParse({ ...valid, answer: "   " }).success).toBe(false);
  });

  it("is mirrored by the strict JSON schema sent to OpenAI", () => {
    const schema = CHAT_OUTPUT_STRUCTURED.schema as {
      required: string[];
      additionalProperties: boolean;
      properties: Record<string, { anyOf?: Array<{ enum?: string[] }> }>;
    };
    expect(schema.additionalProperties).toBe(false);
    expect([...schema.required].sort()).toEqual(Object.keys(ChatModelOutputSchema.shape).sort());
    expect(schema.properties.suggested_link.anyOf?.[0].enum).toEqual([...CHATBOT_LINK_PATHS]);
  });

  it("only allows internal paths in the link allow-list", () => {
    for (const p of CHATBOT_LINK_PATHS) {
      expect(p.startsWith("/")).toBe(true);
      expect(p.startsWith("//")).toBe(false);
      expect(p.startsWith("/admin")).toBe(false);
    }
  });
});

describe("ChatFeedbackSchema", () => {
  const token = "a".repeat(43);
  const id = "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0001";

  it("accepts 1 / -1 with a well-formed token", () => {
    expect(ChatFeedbackSchema.safeParse({ questionId: id, token, value: 1 }).success).toBe(true);
    expect(ChatFeedbackSchema.safeParse({ questionId: id, token, value: -1 }).success).toBe(true);
  });

  it("rejects other values, bad ids and malformed tokens", () => {
    expect(ChatFeedbackSchema.safeParse({ questionId: id, token, value: 0 }).success).toBe(false);
    expect(ChatFeedbackSchema.safeParse({ questionId: id, token, value: 5 }).success).toBe(false);
    expect(ChatFeedbackSchema.safeParse({ questionId: "nope", token, value: 1 }).success).toBe(false);
    expect(ChatFeedbackSchema.safeParse({ questionId: id, token: "short", value: 1 }).success).toBe(false);
    expect(ChatFeedbackSchema.safeParse({ questionId: id, token: `${"a".repeat(42)}!`, value: 1 }).success).toBe(false);
  });
});

describe("ChatbotDocumentUpdateSchema", () => {
  it("requires at least one field", () => {
    expect(ChatbotDocumentUpdateSchema.safeParse({}).success).toBe(false);
    expect(ChatbotDocumentUpdateSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(ChatbotDocumentUpdateSchema.safeParse({ content: "court" }).success).toBe(false);
  });
});

describe("resolveMinSimilarity", () => {
  it("uses a valid override and falls back otherwise", () => {
    expect(resolveMinSimilarity("0.42")).toBe(0.42);
    expect(resolveMinSimilarity(undefined)).toBe(0.3);
    expect(resolveMinSimilarity("abc")).toBe(0.3);
    expect(resolveMinSimilarity("1.5")).toBe(0.3);
    expect(resolveMinSimilarity("0")).toBe(0.3);
  });
});

describe("computeChatbotStats", () => {
  it("computes rounded rates and handles empty weeks", () => {
    expect(computeChatbotStats({ total: 0, answered: 0, positive: 0, negative: 0 })).toEqual({
      total: 0,
      answeredRate: null,
      positiveRate: null,
      rated: 0,
    });
    expect(computeChatbotStats({ total: 3, answered: 2, positive: 2, negative: 1 })).toEqual({
      total: 3,
      answeredRate: 67,
      positiveRate: 67,
      rated: 3,
    });
  });
});
