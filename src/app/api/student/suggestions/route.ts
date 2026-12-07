import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import {
  SUGGESTION_LIMITS,
  SuggestionCreateSchema,
  checkSuggestionQuota,
  isRateLimitDbError,
  suggestionWindowStart,
} from "@/lib/suggestions";

const STUDENT_COLUMNS = "id, category, message, rating, status, created_at";

// RLS-scoped client throughout: the "Students … own suggestions" policies are
// what limit a student to their own rows, and the insert policy forces
// status='new' with no admin fields.

async function countRecent(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string
) {
  return supabase
    .from("student_suggestions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gt("created_at", suggestionWindowStart().toISOString());
}

async function GETHandler() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [list, recent] = await Promise.all([
    supabase
      .from("student_suggestions")
      .select(STUDENT_COLUMNS)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    countRecent(supabase, user.id),
  ]);

  if (list.error) return NextResponse.json({ error: list.error.message }, { status: 500 });
  const { remaining } = checkSuggestionQuota(recent.count ?? 0);
  return NextResponse.json({ data: list.data ?? [], remainingToday: remaining });
}

async function POSTHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = SuggestionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid suggestion", issues: parsed.error.flatten() }, { status: 400 });
  }

  const recent = await countRecent(supabase, user.id);
  if (recent.error) return NextResponse.json({ error: recent.error.message }, { status: 500 });
  const quota = checkSuggestionQuota(recent.count ?? 0);
  if (!quota.allowed) {
    return NextResponse.json(
      { error: "rate_limited", limit: SUGGESTION_LIMITS.perDay, remainingToday: 0 },
      { status: 429 }
    );
  }

  const { data, error } = await supabase
    .from("student_suggestions")
    .insert({
      user_id: user.id,
      category: parsed.data.category,
      message: parsed.data.message,
      rating: parsed.data.rating ?? null,
    })
    .select(STUDENT_COLUMNS)
    .single();

  // The DB trigger is the final word on the limit (concurrent requests).
  if (isRateLimitDbError(error)) {
    return NextResponse.json(
      { error: "rate_limited", limit: SUGGESTION_LIMITS.perDay, remainingToday: 0 },
      { status: 429 }
    );
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data, remainingToday: quota.remaining - 1 }, { status: 201 });
}

export const GET = withErrorReporting(GETHandler);
export const POST = withErrorReporting(POSTHandler);
