import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks ────────────────────────────────────────────────────────────────────
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "admin-1" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { role: "admin", id: "admin-1" } }) }),
      }),
    }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({}) }));

const STUDENT_ID = "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0009";
const updatedProfile = { id: STUDENT_ID, assigned_plan_ee: "PLAN_10000" };

type PaymentFailure = { plans: string[]; message: string; code: string | null };
const updateUser = vi.fn(async () => ({
  profile: updatedProfile,
  paymentFailure: null as PaymentFailure | null,
}));
vi.mock("@/lib/admin/queries", () => ({
  updateUser: () => updateUser(),
  deleteUser: vi.fn(),
}));

const reportError = vi.fn(async (_input: Record<string, unknown>) => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (input: Record<string, unknown>) => reportError(input),
  resolveUserIdFromCookieHeader: async () => null,
}));

const { NextRequest } = await import("next/server");
const { PATCH } = await import("../route");

function patch(body: unknown) {
  return PATCH(
    new NextRequest(`https://x.test/api/admin/users/${STUDENT_ID}`, {
      method: "PATCH",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    { params: Promise.resolve({ userId: STUDENT_ID }) }
  );
}

const upgrade = { assigned_plan_ee: "PLAN_10000", bill_plan_change: true };

describe("PATCH /api/admin/users/[userId] — billed plan change", () => {
  beforeEach(() => {
    updateUser.mockClear();
    reportError.mockClear();
  });

  it("returns no warning and files no ticket when the sale is recorded", async () => {
    const res = await patch(upgrade);

    expect(res.status).toBe(200);
    const json = (await res.json()) as { warning?: string };
    expect(json.warning).toBeUndefined();
    expect(reportError).not.toHaveBeenCalled();
  });

  it("keeps the update, warns the admin and files a ticket when the sale is not recorded", async () => {
    updateUser.mockImplementationOnce(async () => ({
      profile: updatedProfile,
      paymentFailure: { plans: ["PLAN_10000"], message: "fetch failed", code: null },
    }));

    const res = await patch(upgrade);

    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { id: string }; warning?: string };
    expect(json.data.id).toBe(STUDENT_ID);
    expect(json.warning).toContain("Montant à régler");
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError.mock.calls[0][0]).toMatchObject({
      route: `/api/admin/users/${STUDENT_ID}`,
      userId: STUDENT_ID,
      context: { stage: "plan_change", plans: ["PLAN_10000"], dbError: "fetch failed" },
    });
  });
});
