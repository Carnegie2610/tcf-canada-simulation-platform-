import { describe, it, expect, vi, beforeEach } from "vitest";
import { EmailAlreadyRegisteredError } from "@/lib/admin/errors";

// ── Mocks ────────────────────────────────────────────────────────────────────
let role: string | null = "admin";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "admin-1" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: role ? { role, id: "admin-1" } : null }) }),
      }),
    }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({}) }));

const createdProfile = {
  id: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0009",
  email: "awa@example.com",
  full_name: "Awa Ngono",
  role: "student",
};
type PaymentFailure = { plans: string[]; message: string; code: string | null };
const createUser = vi.fn(async (_client: unknown, input: { role: string }) => ({
  profile: { ...createdProfile, role: input.role },
  paymentFailure: null as PaymentFailure | null,
}));
vi.mock("@/lib/admin/queries", () => ({
  listUsers: vi.fn(),
  createUser: (client: unknown, input: { role: string }) => createUser(client, input),
}));

type WelcomeResult = { sent: true; id: string } | { sent: false; reason: string };
const sendWelcomeEmail = vi.fn<(req: Record<string, unknown>, route: string) => Promise<WelcomeResult>>();
vi.mock("@/lib/email/sendWelcomeEmail", () => ({
  sendWelcomeEmail: (req: Record<string, unknown>, route: string) => sendWelcomeEmail(req, route),
}));

const reportError = vi.fn(async (_input: Record<string, unknown>) => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (input: Record<string, unknown>) => reportError(input),
  resolveUserIdFromCookieHeader: async () => null,
}));

// `after()` needs a live request scope; run the callback right away instead.
const scheduled: Promise<unknown>[] = [];
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (task: () => Promise<unknown>) => {
      scheduled.push(task());
    },
  };
});

const { NextRequest } = await import("next/server");
const { POST } = await import("../route");

function post(body: unknown) {
  return new NextRequest("https://x.test/api/admin/users", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

const studentBody = {
  email: "awa@example.com",
  full_name: "Awa Ngono",
  password: "motdepasse123",
  role: "student",
  assigned_plan_ee: "PLAN_10000",
  assigned_plan_eo: null,
  ee_simulations_quota: 80,
  eo_simulations_quota: 0,
  ai_corrections_enabled: true,
  expires_at: "2027-01-15T12:00:00.000Z",
};

describe("POST /api/admin/users — welcome email", () => {
  beforeEach(() => {
    role = "admin";
    createUser.mockClear();
    reportError.mockClear();
    sendWelcomeEmail.mockReset();
    scheduled.length = 0;
  });

  it("sends the welcome email to a new student with their plan details", async () => {
    sendWelcomeEmail.mockResolvedValue({ sent: true, id: "email_1" });

    const res = await POST(post(studentBody));
    await Promise.all(scheduled);

    expect(res.status).toBe(201);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    const [req, route] = sendWelcomeEmail.mock.calls[0];
    expect(route).toBe("/api/admin/users");
    expect(req).toMatchObject({
      userId: createdProfile.id,
      email: "awa@example.com",
      fullName: "Awa Ngono",
      assignedPlanEe: "PLAN_10000",
      assignedPlanEo: null,
      eeQuota: 80,
      eoQuota: 0,
      expiresAt: "2027-01-15T12:00:00.000Z",
    });
  });

  it("still creates the account when the email fails", async () => {
    sendWelcomeEmail.mockResolvedValue({ sent: false, reason: "send_failed" });

    const res = await POST(post(studentBody));
    await Promise.all(scheduled);

    expect(res.status).toBe(201);
    const json = (await res.json()) as { data: { id: string } };
    expect(json.data.id).toBe(createdProfile.id);
  });

  it("does not email staff accounts", async () => {
    const res = await POST(
      post({
        email: "staff@example.com",
        full_name: "Admin Two",
        password: "motdepasse123",
        role: "admin",
      })
    );
    await Promise.all(scheduled);

    expect(res.status).toBe(201);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });

  it("does not email when account creation fails", async () => {
    createUser.mockRejectedValueOnce(new Error("User already registered"));

    const res = await POST(post(studentBody));
    await Promise.all(scheduled);

    expect(res.status).toBe(500);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/users — duplicate email", () => {
  beforeEach(() => {
    role = "admin";
    reportError.mockClear();
    sendWelcomeEmail.mockReset();
  });

  it("answers 409 with a clear message and files no ticket", async () => {
    createUser.mockRejectedValueOnce(new EmailAlreadyRegisteredError());

    const res = await POST(post(studentBody));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Un compte existe déjà avec cet e-mail." });
    expect(reportError).not.toHaveBeenCalled();
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/users — payment recording", () => {
  beforeEach(() => {
    role = "admin";
    createUser.mockClear();
    reportError.mockClear();
    sendWelcomeEmail.mockReset();
    sendWelcomeEmail.mockResolvedValue({ sent: true, id: "email_1" });
    scheduled.length = 0;
  });

  it("returns no warning and files no ticket when the payment is recorded", async () => {
    const res = await POST(post(studentBody));
    await Promise.all(scheduled);

    expect(res.status).toBe(201);
    const json = (await res.json()) as { warning?: string };
    expect(json.warning).toBeUndefined();
    expect(reportError).not.toHaveBeenCalled();
  });

  it("keeps the account, warns the admin and files a ticket when the payment is not recorded", async () => {
    createUser.mockImplementationOnce(async (_client, input) => ({
      profile: { ...createdProfile, role: input.role },
      paymentFailure: { plans: ["PLAN_10000"], message: "connection reset", code: null },
    }));

    const res = await POST(post(studentBody));
    await Promise.all(scheduled);

    expect(res.status).toBe(201);
    const json = (await res.json()) as { data: { id: string }; warning?: string };
    expect(json.data.id).toBe(createdProfile.id);
    expect(json.warning).toContain("Montant à régler");

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError.mock.calls[0][0]).toMatchObject({
      source: "api",
      route: "/api/admin/users",
      userId: createdProfile.id,
      context: {
        stage: "create_user",
        plans: ["PLAN_10000"],
        dbError: "connection reset",
        dbCode: null,
      },
    });
    // The welcome email still goes out: the student's account is fine.
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
  });
});
