import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { ChatbotQuestionsQuerySchema } from "@/lib/chatbot/schemas";
import {
  CHATBOT_QUESTION_COLUMNS,
  CHATBOT_QUESTIONS_PAGE_SIZE,
  computeChatbotStats,
} from "@/lib/chatbot/admin";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Question log (filterable, paginated) + this week's stats. */
async function GETHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const parsed = ChatbotQuestionsQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsed.success) return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  const { filter, page } = parsed.data;
  const from = (page - 1) * CHATBOT_QUESTIONS_PAGE_SIZE;

  let listQuery = supabase
    .from("chatbot_questions")
    .select(CHATBOT_QUESTION_COLUMNS, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + CHATBOT_QUESTIONS_PAGE_SIZE - 1);
  if (filter === "off_topic") listQuery = listQuery.eq("outcome", "off_topic");
  if (filter === "unanswered") listQuery = listQuery.in("outcome", ["no_match", "error"]);
  if (filter === "negative") listQuery = listQuery.eq("feedback", -1);

  const since = new Date(Date.now() - WEEK_MS).toISOString();
  const weekCount = (apply?: "answered" | "positive" | "negative") => {
    let q = supabase
      .from("chatbot_questions")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since);
    if (apply === "answered") q = q.eq("outcome", "answered");
    if (apply === "positive") q = q.eq("feedback", 1);
    if (apply === "negative") q = q.eq("feedback", -1);
    return q;
  };

  const [list, total, answered, positive, negative] = await Promise.all([
    listQuery,
    weekCount(),
    weekCount("answered"),
    weekCount("positive"),
    weekCount("negative"),
  ]);
  if (list.error) return NextResponse.json({ error: list.error.message }, { status: 500 });

  return NextResponse.json({
    data: list.data ?? [],
    total: list.count ?? 0,
    page,
    pageSize: CHATBOT_QUESTIONS_PAGE_SIZE,
    stats: computeChatbotStats({
      total: total.count ?? 0,
      answered: answered.count ?? 0,
      positive: positive.count ?? 0,
      negative: negative.count ?? 0,
    }),
  });
}

export const GET = withErrorReporting(GETHandler);
