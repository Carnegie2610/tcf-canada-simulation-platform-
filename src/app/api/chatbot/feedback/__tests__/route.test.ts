import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { generateFeedbackToken, hashFeedbackToken } from "@/lib/chatbot/questionLog";

// ── Mocks ────────────────────────────────────────────────────────────────────
const QUESTION_ID = "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0001";
const OWNER_TOKEN = generateFeedbackToken();

let storedRow: { id: string; feedback_token_hash: string } | null = null;
const updates: Array<{ values: Record<string, unknown>; id: unknown }> = [];

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_col: string, id: unknown) => ({
          maybeSingle: async () => ({ data: storedRow && storedRow.id === id ? storedRow : null, error: null }),
        }),
      }),
      update: (values: Record<string, unknown>) => ({
        eq: async (_col: string, id: unknown) => {
          updates.push({ values, id });
          return { error: null };
        },
      }),
    }),
  }),
}));

vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));

const { PATCH } = await import("../route");

function patch(body: unknown): NextRequest {
  return new NextRequest("https://x.test/api/chatbot/feedback", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.1" },
  });
}

describe("PATCH /api/chatbot/feedback", () => {
  beforeEach(() => {
    storedRow = { id: QUESTION_ID, feedback_token_hash: hashFeedbackToken(OWNER_TOKEN) };
    updates.length = 0;
  });

  it("lets the asker rate their own answer", async () => {
    const res = await PATCH(patch({ questionId: QUESTION_ID, token: OWNER_TOKEN, value: -1 }));
    expect(res.status).toBe(204);
    expect(updates).toEqual([{ values: { feedback: -1 }, id: QUESTION_ID }]);
  });

  it("refuses someone else's token with the same 404 as an unknown question", async () => {
    const wrong = await PATCH(patch({ questionId: QUESTION_ID, token: generateFeedbackToken(), value: 1 }));
    expect(wrong.status).toBe(404);

    storedRow = null;
    const missing = await PATCH(patch({ questionId: QUESTION_ID, token: OWNER_TOKEN, value: 1 }));
    expect(missing.status).toBe(404);

    expect(updates).toHaveLength(0);
  });

  it("validates the body", async () => {
    expect((await PATCH(patch({ questionId: QUESTION_ID, token: OWNER_TOKEN, value: 3 }))).status).toBe(400);
    expect((await PATCH(patch({ questionId: "x", token: OWNER_TOKEN, value: 1 }))).status).toBe(400);
    expect((await PATCH(patch({ questionId: QUESTION_ID, value: 1 }))).status).toBe(400);
    expect(updates).toHaveLength(0);
  });
});
