import { z } from "zod";

// Isomorphic definitions for student suggestions (student form, admin board,
// API routes). Limits must match supabase/migrations/20240044000000_student_suggestions.sql.

export const SUGGESTION_CATEGORIES = [
  "contenu",
  "fonctionnalite",
  "correction_ia",
  "tarifs",
  "autre",
] as const;
export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number];

export const SUGGESTION_CATEGORY_LABEL: Record<SuggestionCategory, string> = {
  contenu: "Contenu & sujets",
  fonctionnalite: "Nouvelle fonctionnalité",
  correction_ia: "Correction IA",
  tarifs: "Tarifs & formules",
  autre: "Autre",
};

export const SUGGESTION_STATUSES = ["new", "reviewed", "planned", "done", "declined"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

/** Admin wording. */
export const SUGGESTION_STATUS_LABEL: Record<SuggestionStatus, string> = {
  new: "Nouvelle",
  reviewed: "Lue",
  planned: "Prévue",
  done: "Réalisée",
  declined: "Non retenue",
};

/** Student wording: same statuses, phrased from the student's side. */
export const SUGGESTION_STATUS_LABEL_STUDENT: Record<SuggestionStatus, string> = {
  new: "Envoyée",
  reviewed: "Lue par l'équipe",
  planned: "Prévue",
  done: "Réalisée 🎉",
  declined: "Non retenue",
};

export const SUGGESTION_LIMITS = {
  messageMin: 10,
  messageMax: 2000,
  noteMax: 2000,
  /** Per student, rolling 24 h (also enforced by a DB trigger). */
  perDay: 5,
} as const;

/** Body of POST /api/student/suggestions. */
export const SuggestionCreateSchema = z.object({
  category: z.enum(SUGGESTION_CATEGORIES),
  message: z.string().trim().min(SUGGESTION_LIMITS.messageMin).max(SUGGESTION_LIMITS.messageMax),
  rating: z.number().int().min(1).max(5).nullable().optional(),
});
export type SuggestionCreate = z.infer<typeof SuggestionCreateSchema>;

/** Body of PATCH /api/admin/suggestions/[id]: at least one field. */
export const SuggestionUpdateSchema = z
  .object({
    status: z.enum(SUGGESTION_STATUSES).optional(),
    admin_note: z.string().max(SUGGESTION_LIMITS.noteMax).nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.admin_note !== undefined, {
    message: "Nothing to update",
  });
export type SuggestionUpdate = z.infer<typeof SuggestionUpdateSchema>;

/** Query string of GET /api/admin/suggestions. */
export const SuggestionListQuerySchema = z.object({
  status: z.enum(SUGGESTION_STATUSES).optional(),
  category: z.enum(SUGGESTION_CATEGORIES).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type SuggestionListQuery = z.infer<typeof SuggestionListQuerySchema>;

/** Start of the rolling 24 h window used by the daily limit. */
export function suggestionWindowStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - 24 * 60 * 60 * 1000);
}

/** Decision from the number of suggestions sent in the last 24 h. */
export function checkSuggestionQuota(
  recentCount: number,
  limit: number = SUGGESTION_LIMITS.perDay
): { allowed: boolean; remaining: number } {
  const used = Number.isFinite(recentCount) ? Math.max(0, Math.floor(recentCount)) : limit;
  const remaining = Math.max(0, limit - used);
  return { allowed: remaining > 0, remaining };
}

/** True when a Postgres error is the rate-limit trigger firing. */
export function isRateLimitDbError(error: { message?: string | null } | null | undefined): boolean {
  return Boolean(error?.message?.includes("suggestion_rate_limited"));
}

/**
 * Columns to write for an admin triage update. Any status other than 'new'
 * records who handled it; going back to 'new' clears that.
 */
export function buildSuggestionUpdate(
  input: SuggestionUpdate,
  adminId: string
): { status?: SuggestionStatus; admin_note?: string | null; reviewed_by?: string | null } {
  const update: { status?: SuggestionStatus; admin_note?: string | null; reviewed_by?: string | null } = {};
  if (input.status) {
    update.status = input.status;
    update.reviewed_by = input.status === "new" ? null : adminId;
  }
  if (input.admin_note !== undefined) {
    const note = input.admin_note?.trim();
    update.admin_note = note ? note : null;
  }
  return update;
}

// ---------------------------------------------------------------------------
// Shapes returned by the API.
// ---------------------------------------------------------------------------
export interface StudentSuggestion {
  id: string;
  category: SuggestionCategory;
  message: string;
  rating: number | null;
  status: SuggestionStatus;
  created_at: string;
}

export interface AdminSuggestion extends StudentSuggestion {
  admin_note: string | null;
  updated_at: string;
  author: { full_name: string | null; email: string | null } | null;
}

export interface AdminSuggestionListResponse {
  data: AdminSuggestion[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<SuggestionStatus, number>;
}
