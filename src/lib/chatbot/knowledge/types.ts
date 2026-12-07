import type { ChatbotDocumentSource } from "@/lib/chatbot/schemas";

/** A knowledge-base chunk generated from the code (not written by an admin). */
export interface SeedDocument {
  /** Stable id across syncs, e.g. "plan:PLAN_5000", "faq:2". */
  seedKey: string;
  title: string;
  content: string;
  source: Exclude<ChatbotDocumentSource, "custom">;
}
