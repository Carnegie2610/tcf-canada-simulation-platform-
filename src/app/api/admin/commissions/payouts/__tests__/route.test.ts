import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ── Mocks ────────────────────────────────────────────────────────────────────
let sessionUser: { id: string } | null = { id: "admin-1" };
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

const overview = {
  outstanding: { eoAmount: 0, eeAmount: 0, total: 0, paymentCount: 0, paymentIds: [], oldestUnsettledAt: null },
  receipts: { pendingAmount: 0, pendingCount: 0, notReceivedAmount: 0, notReceivedCount: 0, awaitingViewerCount: 0 },
  history: [],
  historyTotal: 1,
  historyPage: 1,
};
const loadPayoutOverview = vi.fn(async () => overview);
vi.mock("@/lib/admin/payoutQueries", () => ({
  loadPayoutOverview: (...args: unknown[]) => loadPayoutOverview(...(args as [])),
}));

const reportError = vi.fn(async () => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (...args: unknown[]) => reportError(...(args as [])),
  resolveUserIdFromCookieHeader: async () => null,
}));

const { GET, POST } = await import("../route");

// ── Helpers ──────────────────────────────────────────────────────────────────
const URL_BASE = "https://x.test/api/admin/commissions/payouts";
const validBody = {
  amount: 5250,
  paymentIds: ["0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0001", "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0002"],
  payeeEmail: "ronsard44djoumessi@gmail.com",
  paymentMethod: "orange_money",
  transactionReference: " OM-2026-001 ",
  note: "",
};

function post(body: unknown): NextRequest {
  return new NextRequest(URL_BASE, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("/api/admin/commissions/payouts", () => {
  beforeEach(() => {
    sessionUser = { id: "admin-1" };
    role = "super_admin";
    rpc.mockReset();
    loadPayoutOverview.mockClear();
    reportError.mockClear();
  });

  it("GET returns 401 when signed out", async () => {
    sessionUser = null;
    const res = await GET(new NextRequest(URL_BASE));
    expect(res.status).toBe(401);
  });

  it("GET returns 403 for a regular admin (super_admin only)", async () => {
    role = "admin";
    const res = await GET(new NextRequest(URL_BASE));
    expect(res.status).toBe(403);
    expect(loadPayoutOverview).not.toHaveBeenCalled();
  });

  it("GET returns the overview for the requested page", async () => {
    const res = await GET(new NextRequest(`${URL_BASE}?page=3`));
    expect(res.status).toBe(200);
    expect(loadPayoutOverview).toHaveBeenCalledWith(expect.anything(), 3, { userId: "admin-1", email: null });
    expect(await res.json()).toEqual(overview);
  });

  it("GET falls back to page 1 for a bad page param", async () => {
    await GET(new NextRequest(`${URL_BASE}?page=-2`));
    expect(loadPayoutOverview).toHaveBeenCalledWith(expect.anything(), 1, { userId: "admin-1", email: null });
  });

  it("POST rejects malformed JSON and invalid bodies with 400", async () => {
    expect((await POST(post("{not json"))).status).toBe(400);
    expect((await POST(post({ ...validBody, amount: 0 }))).status).toBe(400);
    expect((await POST(post({ ...validBody, transactionReference: "" }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("POST returns 403 for a regular admin without touching the database", async () => {
    role = "admin";
    const res = await POST(post(validBody));
    expect(res.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("POST settles through settle_commissions() with the session user and normalized input", async () => {
    rpc.mockResolvedValue({ data: { id: "payout-1" }, error: null });
    const res = await POST(post(validBody));
    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("settle_commissions", {
      p_payment_ids: validBody.paymentIds,
      p_expected_amount: 5250,
      p_payee_email: "ronsard44djoumessi@gmail.com",
      p_payment_method: "orange_money",
      p_transaction_reference: "OM-2026-001",
      p_note: null,
      p_created_by: "admin-1",
    });
    const body = (await res.json()) as { payout: { id: string }; historyTotal: number };
    expect(body.payout.id).toBe("payout-1");
    expect(body.historyTotal).toBe(1);
  });

  it("POST returns 409 payments_changed when the outstanding set moved", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "payments_changed", code: "P0001" } });
    const res = await POST(post(validBody));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "De nouveaux paiements ont été enregistrés, veuillez rafraîchir.",
      code: "payments_changed",
    });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("POST returns 409 duplicate_reference for a reused transaction reference", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "duplicate key", code: "23505" } });
    const res = await POST(post(validBody));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe("duplicate_reference");
  });

  it("POST files an error ticket for an unexpected database failure", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "connection reset" } });
    const res = await POST(post(validBody));
    expect(res.status).toBe(500);
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});
