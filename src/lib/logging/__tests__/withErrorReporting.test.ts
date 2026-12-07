import { describe, it, expect, vi, beforeEach } from "vitest";

const reportError = vi.fn(async () => {});
vi.mock("../reportError", () => ({
  reportError: (...args: unknown[]) => reportError(...(args as [])),
  resolveUserIdFromCookieHeader: async () => "user-from-session",
}));

const { withErrorReporting, extractErrorMessage } = await import("../withErrorReporting");

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("withErrorReporting", () => {
  beforeEach(() => reportError.mockClear());

  it("passes successful responses through without reporting", async () => {
    const handler = withErrorReporting(async (_req: Request) => json({ ok: true }, 200));
    const res = await handler(new Request("https://x.test/api/ok"));
    expect(res.status).toBe(200);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("does not report 4xx client errors", async () => {
    const handler = withErrorReporting(async (_req: Request) => json({ error: "Forbidden" }, 403));
    await handler(new Request("https://x.test/api/admin"));
    expect(reportError).not.toHaveBeenCalled();
  });

  it("files a handled 500 with the route, message and session user, and returns the original body", async () => {
    const handler = withErrorReporting(async (_req: Request, _ctx: { params: Promise<{ id: string }> }) =>
      json({ error: "relation \"x\" does not exist" }, 500)
    );
    const res = await handler(new Request("https://x.test/api/admin/things/abc?q=1", { method: "PATCH" }), {
      params: Promise.resolve({ id: "abc" }),
    });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "relation \"x\" does not exist" });
    expect(reportError).toHaveBeenCalledWith({
      source: "api",
      route: "/api/admin/things/abc",
      message: 'HTTP 500: relation "x" does not exist',
      userId: "user-from-session",
      context: { method: "PATCH", status: 500, handled: true },
    });
  });

  it("lets thrown errors propagate (onRequestError files those) without double-reporting", async () => {
    const handler = withErrorReporting(async (_req: Request): Promise<Response> => {
      throw new Error("kaboom");
    });
    await expect(handler(new Request("https://x.test/api/x"))).rejects.toThrow("kaboom");
    expect(reportError).not.toHaveBeenCalled();
  });

  it("works for handlers without a request argument", async () => {
    const handler = withErrorReporting(async () => json({ error: "down" }, 503));
    await handler();
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ route: null, userId: null, message: "HTTP 503: down" })
    );
  });
});

describe("extractErrorMessage", () => {
  it("reads string and object errors, falls back to the status", async () => {
    expect(await extractErrorMessage(json({ error: "boom" }, 500))).toBe("HTTP 500: boom");
    expect(await extractErrorMessage(json({ error: { code: "X" } }, 500))).toBe('HTTP 500: {"code":"X"}');
    expect(await extractErrorMessage(json({ nope: 1 }, 502))).toBe("HTTP 502");
    expect(await extractErrorMessage(new Response("oops", { status: 500 }))).toBe("HTTP 500");
  });
});
