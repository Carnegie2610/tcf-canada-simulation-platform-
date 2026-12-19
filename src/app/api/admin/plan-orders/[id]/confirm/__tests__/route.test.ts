import { describe, it, expect, vi, beforeEach } from "vitest";

const ORDER_ID = "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0009";
let role: string | null = "admin";
let rpcResult: { data: unknown; error: { message: string; code?: string } | null };
const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => rpcResult);
const profile = {
  id: "stu-1",
  email: "awa@example.com",
  full_name: "Awa Ngono",
  assigned_plan_ee: "PLAN_5000",
  assigned_plan_eo: null,
  ee_simulations_quota: 40,
  eo_simulations_quota: 0,
  expires_at: "2027-01-18T10:00:00+00:00",
};

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "admin-1" } } }) },
    // 1st profiles read = the caller's role, 2nd = the confirmed student.
    from: () => ({
      select: (cols: string) => ({
        eq: () => ({ single: async () => ({ data: cols === "role" ? (role ? { role } : null) : profile }) }),
      }),
    }),
    rpc: (fn: string, args: Record<string, unknown>) => rpc(fn, args),
  }),
}));

const sendWelcomeEmail = vi.fn(async (_req: Record<string, unknown>, _route: string) => ({ sent: true, id: "e" }));
vi.mock("@/lib/email/sendWelcomeEmail", () => ({
  sendWelcomeEmail: (req: Record<string, unknown>, route: string) => sendWelcomeEmail(req, route),
}));
vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (task: () => Promise<unknown>) => void task() };
});

const { NextRequest } = await import("next/server");
const { POST } = await import("../route");

const confirm = (id = ORDER_ID) =>
  POST(new NextRequest(`https://x.test/api/admin/plan-orders/${id}/confirm`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  role = "admin";
  rpcResult = { data: { id: ORDER_ID, user_id: "stu-1", status: "confirmed" }, error: null };
  vi.clearAllMocks();
});

describe("POST /api/admin/plan-orders/[id]/confirm", () => {
  it("403 for a student", async () => {
    role = "student";
    expect((await confirm()).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("400 for a bad id", async () => {
    expect((await confirm("nope")).status).toBe(400);
  });

  it("calls confirm_plan_order and sends the activation email", async () => {
    const res = await confirm();
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("confirm_plan_order", { p_order_id: ORDER_ID });
    expect(sendWelcomeEmail).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "stu-1", assignedPlanEe: "PLAN_5000", eeQuota: 40 }),
      `/api/admin/plan-orders/${ORDER_ID}/confirm`
    );
  });

  it("409 when the order was already handled", async () => {
    rpcResult = { data: null, error: { message: "order_not_pending", code: "P0001" } };
    expect((await confirm()).status).toBe(409);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });
});
