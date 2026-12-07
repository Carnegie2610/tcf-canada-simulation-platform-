import { describe, it, expect, vi } from "vitest";

// Regression: error_tickets reaches profiles two ways (resolved_by, and
// many-to-many through error_ticket_users). An embed without an FK hint makes
// PostgREST fail with PGRST201 and the ticket can't be opened.

const selects: Record<string, string> = {};

function query(table: string) {
  const builder = {
    select(columns: string) {
      selects[table] = columns;
      return builder;
    },
    eq: () => builder,
    order: () => builder,
    limit: async () => ({ data: [], error: null }),
    maybeSingle: async () => ({ data: { id: TICKET_ID, resolver: null }, error: null }),
  };
  return builder;
}

const TICKET_ID = "5d0e1a52-2a8e-4d47-9f5e-7d2f7c1a0001";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ from: (table: string) => query(table) }),
}));
vi.mock("@/lib/admin/requireAdminApi", () => ({ requireAdminApi: async () => ({}) }));
vi.mock("@/lib/logging/reportError", () => ({
  reportError: async () => {},
  resolveUserIdFromCookieHeader: async () => null,
}));

const { NextRequest } = await import("next/server");
const { GET } = await import("../route");

describe("GET /api/admin/error-tickets/[id]", () => {
  it("names the resolved_by FK when embedding the resolver profile", async () => {
    const res = await GET(new NextRequest(`https://x.test/api/admin/error-tickets/${TICKET_ID}`), {
      params: Promise.resolve({ id: TICKET_ID }),
    });

    expect(res.status).toBe(200);
    expect(selects.error_tickets).toContain("resolver:profiles!error_tickets_resolved_by_fkey(full_name)");
    // No bare, ambiguous profiles embed on error_tickets.
    expect(selects.error_tickets).not.toMatch(/profiles\(/);
  });
});
