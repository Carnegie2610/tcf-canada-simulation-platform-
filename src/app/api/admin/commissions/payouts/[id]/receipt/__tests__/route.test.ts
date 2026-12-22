import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

let sessionUser: { id: string; email?: string } | null = { id: "dev-1", email: "dev@example.com" };
let role: string | null = "super_admin";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser } }) },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: role ? { role } : null }) }),
      }),
    }),
  }),
}));

type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
const rpc = vi.fn<(fn: string, args: Record<string, unknown>) => Promise<RpcResult>>();
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ rpc }),
}));

const overview = { outstanding: { total: 0 }, receipts: {}, history: [], historyTotal: 0, historyPage: 2 };
const loadPayoutOverview = vi.fn(async () => overview);
vi.mock("@/lib/admin/payoutQueries", () => ({
  loadPayoutOverview: (...args: unknown[]) => loadPayoutOverview(...(args as [])),
}));

vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));

const { POST } = await import("../route");

const PAYOUT_ID = "9a1c0c33-5b7e-4c1f-8f6a-2e9d4b3c0001";

function call(body: unknown, id = PAYOUT_ID) {
  const req = new NextRequest(
    `https://x.test/api/admin/commissions/payouts/${id}/receipt?page=2`,
    { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }
  );
  return POST(req, { params: Promise.resolve({ id }) });
}

beforeEach(() => {
  sessionUser = { id: "dev-1", email: "dev@example.com" };
  role = "super_admin";
  rpc.mockReset();
  rpc.mockResolvedValue({ data: { id: PAYOUT_ID }, error: null });
  loadPayoutOverview.mockClear();
});

describe("POST /api/admin/commissions/payouts/[id]/receipt", () => {
  it("rejects signed-out users and non super admins", async () => {
    sessionUser = null;
    expect((await call({ status: "received" })).status).toBe(401);
    sessionUser = { id: "a-1", email: "a@example.com" };
    role = "admin";
    expect((await call({ status: "received" })).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("confirms receipt and returns the refreshed overview for the viewer", async () => {
    const res = await call({ status: "received" });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("respond_to_payout", {
      p_payout_id: PAYOUT_ID,
      p_user_id: "dev-1",
      p_status: "received",
      p_comment: null,
    });
    expect(loadPayoutOverview).toHaveBeenCalledWith(expect.anything(), 2, {
      userId: "dev-1",
      email: "dev@example.com",
    });
    expect(await res.json()).toEqual(overview);
  });

  it("requires a comment for 'Pas reçu' and trims it", async () => {
    const missing = await call({ status: "not_received", comment: "  " });
    expect(missing.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();

    await call({ status: "not_received", comment: "  Rien sur Orange Money " });
    expect(rpc).toHaveBeenCalledWith("respond_to_payout", expect.objectContaining({
      p_status: "not_received",
      p_comment: "Rien sur Orange Money",
    }));
  });

  it("rejects an invalid id or status", async () => {
    expect((await call({ status: "received" }, "not-a-uuid")).status).toBe(404);
    expect((await call({ status: "pending" })).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps 'not the payee' and 'already answered' from the database", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "not_payee" } });
    const notPayee = await call({ status: "received" });
    expect(notPayee.status).toBe(403);
    expect((await notPayee.json()).code).toBe("not_payee");

    rpc.mockResolvedValueOnce({ data: null, error: { message: "already_answered" } });
    expect((await call({ status: "received" })).status).toBe(409);
  });
});
