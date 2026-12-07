import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { syncKnowledgeBase } from "@/lib/chatbot/sync";
import { ChatbotAiError } from "@/lib/chatbot/openai";

// Embedding ~60 chunks is one or two OpenAI calls; headroom for a slow API.
export const maxDuration = 60;

async function POSTHandler() {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY n'est pas configurée : impossible de calculer les embeddings." },
      { status: 503 }
    );
  }

  try {
    const result = await syncKnowledgeBase(supabase, auth.userId);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = err instanceof ChatbotAiError ? 502 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export const POST = withErrorReporting(POSTHandler);
