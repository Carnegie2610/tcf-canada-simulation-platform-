import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { ChatbotDocumentUpdateSchema } from "@/lib/chatbot/schemas";
import { CHATBOT_DOCUMENT_COLUMNS } from "@/lib/chatbot/admin";
import { contentHash, embeddingInput } from "@/lib/chatbot/knowledge";
import { ChatbotAiError, embedTexts } from "@/lib/chatbot/openai";

export const maxDuration = 30;

type Params = { params: Promise<{ id: string }> };

const IdSchema = z.string().uuid();

/**
 * Edit / (de)activate a document. Generated documents (seed_key set) can only be
 * switched on/off: their text comes from the code and would be overwritten by
 * the next sync — change the FAQ / plans / constants instead.
 */
async function PATCHHandler(request: NextRequest, { params }: Params) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const { id } = await params;
  if (!IdSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = ChatbotDocumentUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Modification invalide." }, { status: 400 });
  const patch = parsed.data;

  const { data: current, error: readError } = await supabase
    .from("chatbot_documents")
    .select("id, seed_key, title, content, source")
    .eq("id", id)
    .maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const row = current as { seed_key: string | null; title: string; content: string; source: string };
  const editsText = patch.title !== undefined || patch.content !== undefined;
  if (editsText && row.seed_key !== null) {
    return NextResponse.json(
      {
        error:
          "Ce document est généré automatiquement depuis le site : modifiez la source (FAQ, tarifs…) puis cliquez sur « Synchroniser la base ». Vous pouvez seulement l'activer ou le désactiver ici.",
      },
      { status: 400 }
    );
  }

  const update: Record<string, unknown> = { updated_by: auth.userId };
  if (patch.isActive !== undefined) update.is_active = patch.isActive;

  if (editsText) {
    const next = {
      source: row.source,
      title: patch.title ?? row.title,
      content: patch.content ?? row.content,
    };
    if (next.title !== row.title || next.content !== row.content) {
      try {
        const [embedding] = await embedTexts([embeddingInput(next)]);
        Object.assign(update, {
          title: next.title,
          content: next.content,
          content_hash: contentHash(next),
          embedding,
        });
      } catch (err) {
        const message = err instanceof ChatbotAiError ? err.message : "embedding_failed";
        return NextResponse.json({ error: `Calcul de l'embedding impossible (${message}).` }, { status: 502 });
      }
    }
  }

  const { data, error } = await supabase
    .from("chatbot_documents")
    .update(update)
    .eq("id", id)
    .select(CHATBOT_DOCUMENT_COLUMNS)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

/** Deletes an admin-written document. Generated ones can only be deactivated. */
async function DELETEHandler(_request: NextRequest, { params }: Params) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const { id } = await params;
  if (!IdSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { data, error } = await supabase
    .from("chatbot_documents")
    .delete()
    .eq("id", id)
    .is("seed_key", null)
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json(
      { error: "Document introuvable ou généré automatiquement (désactivez-le plutôt)." },
      { status: 404 }
    );
  }
  return new NextResponse(null, { status: 204 });
}

export const PATCH = withErrorReporting(PATCHHandler);
export const DELETE = withErrorReporting(DELETEHandler);
