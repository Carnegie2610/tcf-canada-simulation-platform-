import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const reportError = vi.fn(async () => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (...args: unknown[]) => reportError(...(args as [])),
}));

let sessionUserId: string | null = "session-user";
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: sessionUserId ? { id: sessionUserId } : null } }),
    },
  }),
}));

const { POST } = await import("../route");

let ipCounter = 0;
function post(body: string, ip = `10.0.0.${++ipCounter}`): NextRequest {
  return new NextRequest("https://x.test/api/errors/report", {
    method: "POST",
    body,
    headers: { "content-type": "application/json", "x-forwarded-for": ip, "user-agent": "vitest" },
  });
}

const valid = { message: "TypeError: x is undefined", route: "/dashboard", kind: "error" };

describe("POST /api/errors/report", () => {
  beforeEach(() => {
    reportError.mockClear();
    sessionUserId = "session-user";
  });

  it("files a valid report as a client ticket and returns 204", async () => {
    const res = await POST(post(JSON.stringify(valid)));
    expect(res.status).toBe(204);
    expect(reportError).toHaveBeenCalledWith({
      source: "client",
      route: "/dashboard",
      message: "TypeError: x is undefined",
      stack: null,
      userId: "session-user",
      context: { kind: "error", digest: null, user_agent: "vitest" },
    });
  });

  it("takes the user from the session, never from the body", async () => {
    await POST(post(JSON.stringify({ ...valid, userId: "attacker-chosen", user_id: "attacker-chosen" })));
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ userId: "session-user" }));

    sessionUserId = null;
    reportError.mockClear();
    await POST(post(JSON.stringify({ ...valid, userId: "attacker-chosen" })));
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ userId: null }));
  });

  it("rejects malformed JSON with 400", async () => {
    const res = await POST(post("{not json"));
    expect(res.status).toBe(400);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("rejects a schema violation with 400", async () => {
    const res = await POST(post(JSON.stringify({ ...valid, kind: "fatal" })));
    expect(res.status).toBe(400);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("rejects an oversized body with 413", async () => {
    const res = await POST(post(JSON.stringify({ ...valid, stack: "x".repeat(20_000) })));
    expect(res.status).toBe(413);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("rate-limits a single IP to 10 reports per minute", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push((await POST(post(JSON.stringify(valid), "203.0.113.9"))).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
  });
});
