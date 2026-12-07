import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import {
  SUGGESTION_STATUSES,
  SuggestionListQuerySchema,
  type SuggestionStatus,
} from "@/lib/suggestions";

const LIST_COLUMNS =
  "id, category, message, rating, status, admin_note, created_at, updated_at, author:profiles!student_suggestions_user_id_fkey(full_name, email)";

async function GETHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const parsed = SuggestionListQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsed.success) return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  const { status, category, page, pageSize } = parsed.data;
  const from = (page - 1) * pageSize;

  let listQuery = supabase
    .from("student_suggestions")
    .select(LIST_COLUMNS, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (status) listQuery = listQuery.eq("status", status);
  if (category) listQuery = listQuery.eq("category", category);

  // Per-status totals for the tab counters (respecting the category filter).
  const countQueries = SUGGESTION_STATUSES.map((s) => {
    let q = supabase
      .from("student_suggestions")
      .select("id", { count: "exact", head: true })
      .eq("status", s);
    if (category) q = q.eq("category", category);
    return q;
  });

  const [list, ...counts] = await Promise.all([listQuery, ...countQueries]);
  if (list.error) return NextResponse.json({ error: list.error.message }, { status: 500 });

  const statusCounts = Object.fromEntries(
    SUGGESTION_STATUSES.map((s, i) => [s, counts[i]?.count ?? 0])
  ) as Record<SuggestionStatus, number>;

  const data = (list.data ?? []).map((row) => {
    const rawAuthor = row.author as
      | { full_name: string | null; email: string | null }
      | { full_name: string | null; email: string | null }[]
      | null;
    const author = Array.isArray(rawAuthor) ? (rawAuthor[0] ?? null) : rawAuthor;
    return { ...row, author };
  });

  return NextResponse.json({ data, total: list.count ?? 0, page, pageSize, counts: statusCounts });
}

export const GET = withErrorReporting(GETHandler);
