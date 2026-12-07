import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildSeedDocuments, contentHash, diffSeedDocuments, embeddingInput, type ExistingSeedRow } from "./knowledge";
import { embedInBatches } from "./openai";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface SyncResult {
  created: number;
  updated: number;
  deleted: number;
  unchanged: number;
  total: number;
}

/**
 * "Synchroniser la base": upserts the documents generated from the code.
 * Only new or changed chunks are embedded (one batched OpenAI call per 64),
 * chunks removed from the code are deleted, and each row's `is_active` switch
 * (set by an admin) is left as is.
 */
export async function syncKnowledgeBase(supabase: ServerClient, adminId: string): Promise<SyncResult> {
  const seeds = buildSeedDocuments();

  const { data, error } = await supabase
    .from("chatbot_documents")
    .select("id, seed_key, content_hash")
    .not("seed_key", "is", null);
  if (error) throw new Error(`chatbot_sync_read_failed: ${error.message}`);
  const existing = (data ?? []) as ExistingSeedRow[];

  const diff = diffSeedDocuments(seeds, existing);
  const toEmbed = [...diff.toCreate, ...diff.toUpdate.map((u) => u.doc)];
  const embeddings = await embedInBatches(toEmbed.map(embeddingInput));

  if (diff.toCreate.length > 0) {
    const { error: insertError } = await supabase.from("chatbot_documents").insert(
      diff.toCreate.map((doc, i) => ({
        seed_key: doc.seedKey,
        title: doc.title,
        content: doc.content,
        source: doc.source,
        content_hash: contentHash(doc),
        embedding: embeddings[i],
        updated_by: adminId,
      }))
    );
    if (insertError) throw new Error(`chatbot_sync_insert_failed: ${insertError.message}`);
  }

  for (const [j, { id, doc }] of diff.toUpdate.entries()) {
    const { error: updateError } = await supabase
      .from("chatbot_documents")
      .update({
        title: doc.title,
        content: doc.content,
        source: doc.source,
        content_hash: contentHash(doc),
        embedding: embeddings[diff.toCreate.length + j],
        updated_by: adminId,
      })
      .eq("id", id);
    if (updateError) throw new Error(`chatbot_sync_update_failed: ${updateError.message}`);
  }

  if (diff.toDelete.length > 0) {
    const { error: deleteError } = await supabase.from("chatbot_documents").delete().in("id", diff.toDelete);
    if (deleteError) throw new Error(`chatbot_sync_delete_failed: ${deleteError.message}`);
  }

  return {
    created: diff.toCreate.length,
    updated: diff.toUpdate.length,
    deleted: diff.toDelete.length,
    unchanged: diff.unchanged,
    total: seeds.length,
  };
}
