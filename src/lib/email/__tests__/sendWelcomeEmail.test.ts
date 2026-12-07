import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ── Mocks ────────────────────────────────────────────────────────────────────
type SendResult =
  | { data: { id: string }; error: null }
  | { data: null; error: { message: string; statusCode: number | null; name: string } };

const send = vi.fn<(payload: Record<string, unknown>, options?: Record<string, unknown>) => Promise<SendResult>>();
const constructed: string[] = [];

vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
    constructor(key: string) {
      constructed.push(key);
    }
  },
}));

const reportError = vi.fn(async (_input: Record<string, unknown>) => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (input: Record<string, unknown>) => reportError(input),
  describeThrown: (err: unknown) => ({
    message: err instanceof Error ? err.message : String(err),
    stack: null,
  }),
}));

const { sendWelcomeEmail, welcomeIdempotencyKey } = await import("../sendWelcomeEmail");

const ROUTE = "/api/admin/users";
const request = {
  userId: "0b6f3a52-2a8e-4d47-9f5e-7d2f7c1a0001",
  email: "Awa.Ngono@Example.com",
  fullName: "awa Ngono",
  assignedPlanEe: "PLAN_10000",
  assignedPlanEo: "PLAN_EO_2000",
  eeQuota: 80,
  eoQuota: 10,
  expiresAt: "2027-01-15T12:00:00.000Z",
};

const ENV_KEYS = ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_REPLY_TO", "APP_URL"] as const;
let savedEnv: Record<string, string | undefined> = {};

describe("sendWelcomeEmail", () => {
  beforeEach(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    ENV_KEYS.forEach((k) => delete process.env[k]);
    process.env.RESEND_API_KEY = "re_test_key";
    send.mockReset();
    reportError.mockClear();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    ENV_KEYS.forEach((k) => {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    });
    vi.restoreAllMocks();
  });

  it("skips quietly when RESEND_API_KEY is missing", async () => {
    delete process.env.RESEND_API_KEY;
    await expect(sendWelcomeEmail(request, ROUTE)).resolves.toEqual({
      sent: false,
      reason: "not_configured",
    });
    expect(send).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it("sends a personalised email with the right sender, recipient and idempotency key", async () => {
    send.mockResolvedValue({ data: { id: "email_123" }, error: null });

    await expect(sendWelcomeEmail(request, ROUTE)).resolves.toEqual({ sent: true, id: "email_123" });

    expect(send).toHaveBeenCalledTimes(1);
    const [payload, options] = send.mock.calls[0];
    expect(payload.from).toBe("Objectif 4C2 <support@objectif4c2.com>");
    expect(payload.replyTo).toBe("support@objectif4c2.com");
    expect(payload.to).toEqual(["awa.ngono@example.com"]);
    expect(payload.subject).toBe("Bienvenue sur Objectif 4C2, Awa 🎉");
    expect(String(payload.html)).toContain("Forfait Standard");
    expect(String(payload.html)).toContain("Forfait Oral Essentiel");
    expect(String(payload.html)).toContain(
      "https://objectif4c2.com/login?email=awa.ngono%40example.com"
    );
    expect(String(payload.text)).toContain("80 simulations d'expression écrite");
    expect(options).toEqual({ idempotencyKey: welcomeIdempotencyKey(request.userId) });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("honours APP_URL and EMAIL_FROM overrides", async () => {
    process.env.APP_URL = "http://localhost:3000/";
    process.env.EMAIL_FROM = "Test <test@example.com>";
    send.mockResolvedValue({ data: { id: "email_456" }, error: null });

    await sendWelcomeEmail(request, ROUTE);

    const [payload] = send.mock.calls[0];
    expect(payload.from).toBe("Test <test@example.com>");
    expect(String(payload.html)).toContain("http://localhost:3000/login?email=");
  });

  it("files an error ticket and returns sent:false when Resend returns an error", async () => {
    send.mockResolvedValue({
      data: null,
      error: { message: "The objectif4c2.com domain is not verified", statusCode: 403, name: "validation_error" },
    });

    await expect(sendWelcomeEmail(request, ROUTE)).resolves.toEqual({
      sent: false,
      reason: "send_failed",
    });
    expect(reportError).toHaveBeenCalledTimes(1);
    const filed = reportError.mock.calls[0][0];
    expect(filed.source).toBe("api");
    expect(filed.route).toBe(ROUTE);
    expect(filed.userId).toBe(request.userId);
    expect(String(filed.message)).toContain("domain is not verified");
  });

  it("never throws when the SDK itself throws", async () => {
    send.mockRejectedValue(new Error("network down"));

    await expect(sendWelcomeEmail(request, ROUTE)).resolves.toEqual({
      sent: false,
      reason: "send_failed",
    });
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(String(reportError.mock.calls[0][0].message)).toContain("network down");
  });

  it("rejects invalid input without sending", async () => {
    await expect(
      sendWelcomeEmail({ ...request, email: "not-an-email" }, ROUTE)
    ).resolves.toEqual({ sent: false, reason: "invalid_input" });
    expect(send).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});
