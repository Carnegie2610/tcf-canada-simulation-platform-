import { beforeEach, describe, expect, it, vi } from "vitest";

let submission: { id: string; is_completed: boolean } | null;
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const query = {
      select: () => query,
      eq: () => query,
      single: async () => ({ data: submission }),
    };
    return {
      auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
      from: () => query,
    };
  },
}));

type Signed = {
  data: { signedUrl: string; token: string; path: string } | null;
  error: { message: string } | null;
};
const sign = vi.fn<(path: string, options?: { upsert: boolean }) => Promise<Signed>>();
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    storage: {
      getBucket: async () => ({ data: { name: "oral-recordings" } }),
      from: () => ({ createSignedUploadUrl: sign }),
    },
  }),
}));

const reportError = vi.fn(async (_input: Record<string, unknown>) => {});
vi.mock("@/lib/logging/reportError", () => ({
  reportError: (input: Record<string, unknown>) => reportError(input),
  resolveUserIdFromCookieHeader: async () => null,
}));

const { NextRequest } = await import("next/server");
const { POST } = await import("../route");

function post() {
  return POST(
    new NextRequest("https://x.test/api/student/oral-submissions/sub-1/upload-url", {
      method: "POST",
      body: JSON.stringify({ taskNumber: 1, mimeType: "audio/mp4" }),
    }),
    { params: Promise.resolve({ submissionId: "sub-1" }) }
  );
}

describe("POST upload-url", () => {
  beforeEach(() => {
    submission = { id: "sub-1", is_completed: false };
    reportError.mockClear();
    sign.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("signs with upsert so a retry can replace an already uploaded task", async () => {
    const path = "user-1/sub-1/task-1.m4a";
    sign.mockResolvedValue({ data: { signedUrl: "https://s", token: "t", path }, error: null });

    const res = await post();

    expect(res.status).toBe(200);
    expect(sign).toHaveBeenCalledWith(path, { upsert: true });
  });

  it("refuses a completed submission without signing anything", async () => {
    submission = { id: "sub-1", is_completed: true };
    expect((await post()).status).toBe(400);
    expect(sign).not.toHaveBeenCalled();
  });

  it("puts the storage reason in the error ticket", async () => {
    sign.mockResolvedValue({ data: null, error: { message: "Bucket not found" } });

    expect((await post()).status).toBe(500);
    expect(reportError.mock.calls[0][0]).toMatchObject({
      message: "HTTP 500: signing_failed: Bucket not found",
    });
  });
});
