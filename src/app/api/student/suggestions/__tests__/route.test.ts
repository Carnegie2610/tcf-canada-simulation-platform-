import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// ── Mocks ────────────────────────────────────────────────────────────────────
let sessionUser: { id: string } | null = { id: "student-1" };
let recentCount = 0;
let insertResult: { data: unknown; error: { message: string } | null } = { data: null, error: null };
const insertSpy = vi.fn();

function countChain() {
  const chain = {
    eq: () => chain,
    gt: async () => ({ count: recentCount, error: null }),
  };
  return chain;
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser } }) },
    from: () => ({
      select: () => countChain(),
      insert: (row: unknown) => {
        insertSpy(row);
        return { select: () => ({ single: async () => insertResult }) };
      },
    }),
  }),
}));

const reportError = vi.fn(async () => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (...args: unknown[]) => reportError(...(args as [])),
  resolveUserIdFromCookieHeader: async () => null,
}));

const { POST } = await import("../route");

function post(body: unknown): NextRequest {
  return new NextRequest("https://x.test/api/student/suggestions", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

const valid = { category: "fonctionnalite", message: "Pouvoir réécouter mes enregistrements oraux", rating: 5 };
const created = { id: "s1", ...valid, status: "new", created_at: "2026-12-07T10:00:00Z" };

describe("POST /api/student/suggestions", () => {
  beforeEach(() => {
    sessionUser = { id: "student-1" };
    recentCount = 0;
    insertResult = { data: created, error: null };
    insertSpy.mockClear();
    reportError.mockClear();
  });

  it("401 when signed out", async () => {
    sessionUser = null;
    const res = await POST(post(valid));
    expect(res.status).toBe(401);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("400 on invalid JSON or body", async () => {
    expect((await POST(post("{nope"))).status).toBe(400);
    expect((await POST(post({ category: "autre", message: "court" }))).status).toBe(400);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("inserts with the session user id, never a client-sent one", async () => {
    const res = await POST(post({ ...valid, user_id: "attacker", status: "done" }));
    expect(res.status).toBe(201);
    expect(insertSpy).toHaveBeenCalledWith({
      user_id: "student-1",
      category: "fonctionnalite",
      message: valid.message,
      rating: 5,
    });
    const json = (await res.json()) as { remainingToday: number };
    expect(json.remainingToday).toBe(4);
  });

  it("429 once the daily limit is reached, without inserting", async () => {
    recentCount = 5;
    const res = await POST(post(valid));
    expect(res.status).toBe(429);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("429 when the DB trigger refuses a concurrent insert", async () => {
    recentCount = 4;
    insertResult = { data: null, error: { message: "suggestion_rate_limited" } };
    const res = await POST(post(valid));
    expect(res.status).toBe(429);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("500 (and an error ticket) on another DB error", async () => {
    insertResult = { data: null, error: { message: "boom" } };
    const res = await POST(post(valid));
    expect(res.status).toBe(500);
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});
