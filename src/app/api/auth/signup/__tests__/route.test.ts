import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks ────────────────────────────────────────────────────────────────────
let existingProfile: { id: string } | null = null;
let linkResult: { data: unknown; error: { code?: string; status?: number; message: string } | null };
let profileInsertError: { message: string } | null = null;
const inserted: Record<string, unknown>[] = [];
const deleteUser = vi.fn(async (_id: string) => ({ error: null }));
const generateLink = vi.fn(async (_args: Record<string, unknown>) => linkResult);

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existingProfile }) }) }),
      insert: async (row: Record<string, unknown>) => {
        inserted.push(row);
        return { error: profileInsertError };
      },
    }),
    auth: { admin: { generateLink: (a: Record<string, unknown>) => generateLink(a), deleteUser: (id: string) => deleteUser(id) } },
  }),
}));

const sendSignupConfirmationEmail = vi.fn(async (_req: Record<string, unknown>, _route: string) => ({ sent: true, id: "em_1" }));
vi.mock("@/lib/email/sendSignupConfirmationEmail", () => ({
  sendSignupConfirmationEmail: (req: Record<string, unknown>, route: string) => sendSignupConfirmationEmail(req, route),
}));

vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));

const { NextRequest } = await import("next/server");
const { POST } = await import("../route");

function post(body: unknown) {
  return new NextRequest("https://x.test/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

const valid = { full_name: "Awa Ngono", email: " Awa@Example.com ", phone: "+237 650000000", password: "motdepasse123" };
const USER_ID = "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0009";

beforeEach(() => {
  existingProfile = null;
  profileInsertError = null;
  inserted.length = 0;
  linkResult = { data: { user: { id: USER_ID }, properties: { hashed_token: "hash_abc" } }, error: null };
  vi.clearAllMocks();
});

describe("POST /api/auth/signup", () => {
  it("creates an unconfirmed user, a student profile with no plan, and sends the confirmation", async () => {
    const res = await POST(post(valid));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, emailSent: true });

    expect(generateLink).toHaveBeenCalledWith(
      expect.objectContaining({ type: "signup", email: "awa@example.com", password: "motdepasse123" })
    );
    expect(inserted[0]).toMatchObject({
      id: USER_ID,
      email: "awa@example.com",
      role: "student",
      assigned_plan_ee: null,
      assigned_plan_eo: null,
      ee_simulations_quota: 0,
      eo_simulations_quota: 0,
      expires_at: null,
    });
    expect(sendSignupConfirmationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID, tokenHash: "hash_abc", type: "signup" }),
      "/api/auth/signup"
    );
  });

  it("rejects a bad payload with 400", async () => {
    const res = await POST(post({ ...valid, password: "court" }));
    expect(res.status).toBe(400);
    expect(generateLink).not.toHaveBeenCalled();
  });

  it("returns 409 when a profile already uses the email", async () => {
    existingProfile = { id: "x" };
    const res = await POST(post(valid));
    expect(res.status).toBe(409);
    expect(generateLink).not.toHaveBeenCalled();
  });

  it("returns 409 when Supabase says the email exists", async () => {
    linkResult = { data: null, error: { code: "email_exists", status: 422, message: "exists" } };
    const res = await POST(post(valid));
    expect(res.status).toBe(409);
  });

  it("deletes the auth user when the profile can't be created", async () => {
    profileInsertError = { message: "boom" };
    const res = await POST(post(valid));
    expect(res.status).toBe(500);
    expect(deleteUser).toHaveBeenCalledWith(USER_ID);
    expect(sendSignupConfirmationEmail).not.toHaveBeenCalled();
  });
});
