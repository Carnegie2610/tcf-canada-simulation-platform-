import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { ChatbotDocumentCreateSchema } from "@/lib/chatbot/schemas";
import { CHATBOT_DOCUMENT_COLUMNS } from "@/lib/chatbot/admin";
import { contentHash, embeddingInput } from "@/lib/chatbot/knowledge";
import { ChatbotAiError, embedTexts } from "@/lib/chatbot/openai";

export const maxDuration = 30;

async function GETHandler() {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const { data, error } = await supabase
    .from("chatbot_documents")
    .select(CHATBOT_DOCUMENT_COLUMNS)
    .order("source", { ascending: true })
    .order("title", { ascending: true })
    .limit(1000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data: data ?? [] });
}

/** Adds an admin-written ("custom") document, embedded right away. */
async function POSTHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = ChatbotDocumentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Titre (3 à 200 caractères) et contenu (10 à 4000 caractères) requis." },
      { status: 400 }
    );
  }
  const doc = { ...parsed.data, source: "custom" as const };

  let embedding: number[];
  try {
    [embedding] = await embedTexts([embeddingInput(doc)]);
  } catch (err) {
    const message = err instanceof ChatbotAiError ? err.message : "embedding_failed";
    return NextResponse.json({ error: `Calcul de l'embedding impossible (${message}).` }, { status: 502 });
  }

  const { data, error } = await supabase
    .from("chatbot_documents")
    .insert({
      seed_key: null,
      title: doc.title,
      content: doc.content,
      source: doc.source,
      content_hash: contentHash(doc),
      embedding,
      updated_by: auth.userId,
    })
    .select(CHATBOT_DOCUMENT_COLUMNS)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data }, { status: 201 });
}

export const GET = withErrorReporting(GETHandler);
export const POST = withErrorReporting(POSTHandler);
