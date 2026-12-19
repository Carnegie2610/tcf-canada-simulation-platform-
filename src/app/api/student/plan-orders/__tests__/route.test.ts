import { describe, it, expect, vi, beforeEach } from "vitest";

let userId: string | null = "stu-1";
let role = "student";
let pending: Record<string, unknown> | null = null;
const updates: Record<string, unknown>[] = [];
const inserts: Record<string, unknown>[] = [];
let insertErrors: ({ code: string; message: string } | null)[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "profiles"
            ? { single: async () => ({ data: { role } }) }
            : { eq: () => ({ maybeSingle: async () => ({ data: pending }) }) },
      }),
    }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      update: (row: Record<string, unknown>) => {
        updates.push(row);
        return { eq: () => ({ eq: async () => ({ error: null }) }) };
      },
      insert: (row: Record<string, unknown>) => {
        inserts.push(row);
        const error = insertErrors.shift() ?? null;
        return {
          select: () => ({
            single: async () => ({ data: error ? null : { id: "o1", ...row }, error }),
          }),
        };
      },
    }),
  }),
}));

vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));

const { NextRequest } = await import("next/server");
const { GET, POST, DELETE } = await import("../route");

const post = (body: unknown) =>
  POST(
    new NextRequest("https://x.test/api/student/plan-orders", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  );

beforeEach(() => {
  userId = "stu-1";
  role = "student";
  pending = null;
  updates.length = 0;
  inserts.length = 0;
  insertErrors = [];
});

describe("/api/student/plan-orders", () => {
  it("401 when not signed in", async () => {
    userId = null;
    expect((await post({ plan_ee: "PLAN_5000" })).status).toBe(401);
  });

  it("403 for staff accounts", async () => {
    role = "admin";
    expect((await post({ plan_ee: "PLAN_5000" })).status).toBe(403);
  });

  it("400 for an unknown plan or an empty order", async () => {
    expect((await post({ plan_ee: "PLAN_FREE" })).status).toBe(400);
    expect((await post({ plan_ee: "PLAN_EO_2000" })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });

  it("computes the amount server-side and ignores a client amount", async () => {
    const res = await post({ plan_ee: "PLAN_10000", plan_eo: "PLAN_EO_3000", amount: 1, user_id: "someone-else" });
    expect(res.status).toBe(201);
    expect(inserts[0]).toMatchObject({ user_id: "stu-1", plan_ee: "PLAN_10000", plan_eo: "PLAN_EO_3000", amount: 13000 });
    expect(inserts[0].reference).toMatch(/^4C2-/);
  });

  it("cancels the previous pending order before placing a new one", async () => {
    await post({ plan_eo: "PLAN_EO_2000" });
    expect(updates[0]).toMatchObject({ status: "cancelled" });
  });

  it("retries on a reference collision", async () => {
    insertErrors = [{ code: "23505", message: "dup" }];
    const res = await post({ plan_ee: "PLAN_2000" });
    expect(res.status).toBe(201);
    expect(inserts).toHaveLength(2);
  });

  it("GET returns the open order", async () => {
    pending = { id: "o1", reference: "4C2-ABCD" };
    const res = await GET();
    expect(await res.json()).toEqual({ data: pending });
  });

  it("DELETE cancels the open order", async () => {
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(updates[0]).toMatchObject({ status: "cancelled" });
  });
});
