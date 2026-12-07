import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { ErrorTicketListQuerySchema, TICKET_STATUSES, type TicketStatus } from "@/lib/logging/errorTickets";

const LIST_COLUMNS =
  "id, source, route, message, status, occurrence_count, affected_user_count, reopened_count, first_seen_at, last_seen_at, admin_note";

async function GETHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const parsed = ErrorTicketListQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }
  const { status, source, page, pageSize } = parsed.data;
  const from = (page - 1) * pageSize;

  let listQuery = supabase
    .from("error_tickets")
    .select(LIST_COLUMNS, { count: "exact" })
    .order("last_seen_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (status) listQuery = listQuery.eq("status", status);
  if (source) listQuery = listQuery.eq("source", source);

  // Per-status totals for the tab counters (respecting the source filter).
  const countQueries = TICKET_STATUSES.map((s) => {
    let q = supabase.from("error_tickets").select("id", { count: "exact", head: true }).eq("status", s);
    if (source) q = q.eq("source", source);
    return q;
  });

  const [list, ...counts] = await Promise.all([listQuery, ...countQueries]);
  if (list.error) return NextResponse.json({ error: list.error.message }, { status: 500 });

  const statusCounts = Object.fromEntries(
    TICKET_STATUSES.map((s, i) => [s, counts[i]?.count ?? 0])
  ) as Record<TicketStatus, number>;

  return NextResponse.json({
    data: list.data ?? [],
    total: list.count ?? 0,
    page,
    pageSize,
    counts: statusCounts,
  });
}

export const GET = withErrorReporting(GETHandler);
