import { describe, it, expect, vi, beforeEach } from "vitest";

let verifyError: { message: string } | null = null;
const verifyOtp = vi.fn(async (_args: Record<string, unknown>) => ({ error: verifyError }));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { verifyOtp: (a: Record<string, unknown>) => verifyOtp(a) } }),
}));
vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));

const { NextRequest } = await import("next/server");
const { GET } = await import("../route");

const get = (qs: string) => GET(new NextRequest(`https://x.test/auth/confirm${qs}`));

beforeEach(() => {
  verifyError = null;
  vi.clearAllMocks();
});

describe("GET /auth/confirm", () => {
  it("verifies the token and sends the student to the dashboard", async () => {
    const res = await get("?token_hash=hash_abcdefgh&type=signup");
    expect(verifyOtp).toHaveBeenCalledWith({ type: "signup", token_hash: "hash_abcdefgh" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://x.test/dashboard?bienvenue=1");
  });

  it("redirects to login with an error when the token is rejected", async () => {
    verifyError = { message: "expired" };
    const res = await get("?token_hash=hash_abcdefgh&type=magiclink");
    expect(res.headers.get("location")).toBe("https://x.test/login?error=lien_expire");
  });

  it("rejects a malformed link without calling Supabase", async () => {
    const res = await get("?type=recovery&token_hash=hash_abcdefgh");
    expect(verifyOtp).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("https://x.test/login?error=lien_expire");
  });
});
