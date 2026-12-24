import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn(async () => ({ error: null }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ rpc }) }));

const { reportError } = await import("../reportError");
const file = () => reportError({ source: "api", route: "/api/x", message: "boom" });

describe("reportError", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rpc.mockClear();
  });

  it("files tickets in production but not from a developer's machine", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");

    vi.stubEnv("NODE_ENV", "development");
    await file();
    expect(rpc).not.toHaveBeenCalled();

    vi.stubEnv("NODE_ENV", "production");
    await file();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
