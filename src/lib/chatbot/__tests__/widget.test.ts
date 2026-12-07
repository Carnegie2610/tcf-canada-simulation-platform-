import { describe, it, expect } from "vitest";
import {
  buildRequestHistory,
  isChatbotHiddenOnPath,
  parseStoredConversation,
  toAssistantMessage,
  type UiMessage,
} from "@/lib/chatbot/widget";
import { createChatRateLimiter } from "@/lib/chatbot/rateLimit";
import { feedbackTokenMatches, generateFeedbackToken, hashFeedbackToken } from "@/lib/chatbot/questionLog";

describe("isChatbotHiddenOnPath", () => {
  it("hides the widget on timed exam pages and in the admin console", () => {
    expect(isChatbotHiddenOnPath("/arena/abc")).toBe(true);
    expect(isChatbotHiddenOnPath("/dashboard/exams/123")).toBe(true);
    expect(isChatbotHiddenOnPath("/dashboard/expression-orale/attempt/xyz")).toBe(true);
    expect(isChatbotHiddenOnPath("/dashboard/expression-orale/attempt/xyz/pending")).toBe(true);
    expect(isChatbotHiddenOnPath("/admin/chatbot")).toBe(true);
  });

  it("shows it on public pages and the rest of the dashboard", () => {
    for (const p of ["/", "/cookies", "/expression-orale", "/dashboard", "/dashboard/exams", "/dashboard/expression-orale", "/dashboard/history", "/dashboard/combinations", null]) {
      expect(isChatbotHiddenOnPath(p)).toBe(false);
    }
  });
});

describe("parseStoredConversation", () => {
  it("returns [] for missing or malformed storage", () => {
    expect(parseStoredConversation(null)).toEqual([]);
    expect(parseStoredConversation("not json")).toEqual([]);
    expect(parseStoredConversation(JSON.stringify({ role: "user" }))).toEqual([]);
    expect(parseStoredConversation(JSON.stringify([{ id: "1", role: "system", content: "x" }]))).toEqual([]);
  });

  it("restores a valid conversation", () => {
    const msgs: UiMessage[] = [
      { id: "1", role: "user", content: "Bonjour" },
      { id: "2", role: "assistant", content: "Bonjour !", suggestedLink: { href: "/#tarifs", label: "Voir les tarifs" } },
    ];
    expect(parseStoredConversation(JSON.stringify(msgs))).toEqual(msgs);
  });
});

describe("buildRequestHistory", () => {
  it("keeps the last 6 real turns, skipping local error messages, and clips long content", () => {
    const msgs: UiMessage[] = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: i === 9 ? "y".repeat(1500) : `m${i}`,
    }));
    msgs.splice(8, 0, { id: "local", role: "assistant", content: "Erreur réseau", local: true });

    const history = buildRequestHistory(msgs);
    expect(history).toHaveLength(6);
    expect(history.some((h) => h.content === "Erreur réseau")).toBe(false);
    expect(history[0].content).toBe("m4");
    expect(history[5].content).toHaveLength(1000);
  });
});

describe("toAssistantMessage", () => {
  const body = {
    answer: "Voici nos forfaits.",
    outcome: "answered",
    suggestWhatsapp: false,
    suggestedLink: { href: "/#tarifs", label: "Voir les tarifs" },
    questionId: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0001",
    feedbackToken: "a".repeat(43),
  };

  it("maps a valid response", () => {
    const m = toAssistantMessage(body, "id-1");
    expect(m).toMatchObject({ id: "id-1", role: "assistant", content: "Voici nos forfaits.", feedback: null });
    expect(m?.suggestedLink?.href).toBe("/#tarifs");
  });

  it("rejects invalid responses and external links", () => {
    expect(toAssistantMessage(null, "x")).toBeNull();
    expect(toAssistantMessage({ error: "boom" }, "x")).toBeNull();
    expect(toAssistantMessage({ ...body, suggestedLink: { href: "https://evil.example", label: "x" } }, "x")).toBeNull();
  });
});

describe("createChatRateLimiter", () => {
  const limits = { perIpPerMinute: 3, perIpPerDay: 5, perUserPerMinute: 2, perUserPerDay: 4 };

  it("blocks an IP after the per-minute limit and lets it through in the next window", () => {
    const limiter = createChatRateLimiter(limits);
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(limiter.check({ ip: "1.1.1.1", userId: null, now: t0 })).toEqual({ allowed: true });
    expect(limiter.check({ ip: "1.1.1.1", userId: null, now: t0 })).toEqual({ allowed: false, scope: "ip" });
    expect(limiter.check({ ip: "2.2.2.2", userId: null, now: t0 })).toEqual({ allowed: true });
    expect(limiter.check({ ip: "1.1.1.1", userId: null, now: t0 + 61_000 })).toEqual({ allowed: true });
  });

  it("enforces the daily IP budget across minute windows", () => {
    const limiter = createChatRateLimiter(limits);
    let t = 0;
    for (let i = 0; i < 5; i++) {
      expect(limiter.check({ ip: "3.3.3.3", userId: null, now: t }).allowed).toBe(true);
      t += 61_000;
    }
    expect(limiter.check({ ip: "3.3.3.3", userId: null, now: t })).toEqual({ allowed: false, scope: "ip" });
  });

  it("limits a signed-in user even when they switch IPs", () => {
    const limiter = createChatRateLimiter(limits);
    expect(limiter.check({ ip: "a", userId: "u1", now: 0 }).allowed).toBe(true);
    expect(limiter.check({ ip: "b", userId: "u1", now: 0 }).allowed).toBe(true);
    expect(limiter.check({ ip: "c", userId: "u1", now: 0 })).toEqual({ allowed: false, scope: "user" });
    expect(limiter.check({ ip: "d", userId: "u2", now: 0 }).allowed).toBe(true);
  });
});

describe("feedback tokens", () => {
  it("generates 43-char base64url tokens and matches only the right one", () => {
    const token = generateFeedbackToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const hash = hashFeedbackToken(token);
    expect(feedbackTokenMatches(token, hash)).toBe(true);
    expect(feedbackTokenMatches(generateFeedbackToken(), hash)).toBe(false);
    expect(feedbackTokenMatches(token, "")).toBe(false);
    expect(feedbackTokenMatches(token, "zz")).toBe(false);
  });
});
