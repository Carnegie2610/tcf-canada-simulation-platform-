import { createHash } from "node:crypto";
import { CHATBOT_LIMITS } from "@/lib/chatbot/config";
import { buildPricingDocuments } from "./pricing";
import {
  buildCoachingDocuments,
  buildExamDocuments,
  buildFaqDocuments,
  buildPlatformDocuments,
} from "./content";
import type { SeedDocument } from "./types";

export type { SeedDocument } from "./types";

/**
 * Every knowledge-base chunk generated from the code. Throws on a duplicate
 * seed key or an over-long chunk so a bad edit fails the tests, not production.
 */
export function buildSeedDocuments(): SeedDocument[] {
  const docs = [
    ...buildPricingDocuments(),
    ...buildCoachingDocuments(),
    ...buildFaqDocuments(),
    ...buildExamDocuments(),
    ...buildPlatformDocuments(),
  ];

  const seen = new Set<string>();
  for (const doc of docs) {
    if (seen.has(doc.seedKey)) throw new Error(`duplicate_seed_key:${doc.seedKey}`);
    seen.add(doc.seedKey);
    if (doc.title.length > CHATBOT_LIMITS.documentTitleMax) throw new Error(`seed_title_too_long:${doc.seedKey}`);
    if (doc.content.length > CHATBOT_LIMITS.documentContentMax) {
      throw new Error(`seed_content_too_long:${doc.seedKey}`);
    }
  }
  return docs;
}

/** sha256 of what gets embedded — unchanged hash ⇒ no re-embedding. */
export function contentHash(doc: { source: string; title: string; content: string }): string {
  return createHash("sha256").update(`${doc.source}\n${doc.title}\n${doc.content}`).digest("hex");
}

/** Text sent to the embeddings API for a document. */
export function embeddingInput(doc: { title: string; content: string }): string {
  return `${doc.title}\n${doc.content}`;
}

export interface ExistingSeedRow {
  id: string;
  seed_key: string;
  content_hash: string;
}

export interface SeedDiff {
  /** New seed keys → insert (need an embedding). */
  toCreate: SeedDocument[];
  /** Existing rows whose content changed → update (need a new embedding). */
  toUpdate: Array<{ id: string; doc: SeedDocument }>;
  /** Rows whose seed key no longer exists in the code (e.g. a removed plan) → delete. */
  toDelete: string[];
  unchanged: number;
}

/**
 * Decides what a sync must do. Only new/changed chunks are (re-)embedded.
 * `is_active` is never touched here: it is the admin's switch, kept across syncs.
 */
export function diffSeedDocuments(seeds: SeedDocument[], existing: ExistingSeedRow[]): SeedDiff {
  const byKey = new Map(existing.map((row) => [row.seed_key, row]));
  const seedKeys = new Set(seeds.map((s) => s.seedKey));
  const diff: SeedDiff = { toCreate: [], toUpdate: [], toDelete: [], unchanged: 0 };

  for (const doc of seeds) {
    const row = byKey.get(doc.seedKey);
    if (!row) diff.toCreate.push(doc);
    else if (row.content_hash !== contentHash(doc)) diff.toUpdate.push({ id: row.id, doc });
    else diff.unchanged += 1;
  }

  for (const row of existing) {
    if (!seedKeys.has(row.seed_key)) diff.toDelete.push(row.id);
  }
  return diff;
}
