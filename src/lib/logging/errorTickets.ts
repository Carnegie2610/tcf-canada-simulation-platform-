import { z } from "zod";

// Shared, isomorphic definitions for the error-ticket system (no server or
// browser APIs here, so both the admin UI and the API routes can import it).

export const ERROR_SOURCES = ["api", "server_render", "client", "pipeline"] as const;
export type ErrorSource = (typeof ERROR_SOURCES)[number];

export const TICKET_STATUSES = ["open", "in_progress", "resolved", "ignored"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Ouvert",
  in_progress: "En cours",
  resolved: "Résolu",
  ignored: "Ignoré",
};

export const ERROR_SOURCE_LABEL: Record<ErrorSource, string> = {
  api: "API",
  server_render: "Rendu serveur",
  client: "Navigateur",
  pipeline: "Évaluation IA",
};

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// Field limits — mirrored by the left(...) truncation in report_error().
export const ERROR_LIMITS = {
  message: 2000,
  stack: 8000,
  route: 500,
  digest: 100,
  userAgent: 300,
  /** Raw body size accepted by POST /api/errors/report. */
  bodyBytes: 16_000,
} as const;

/** Payload the browser sends to POST /api/errors/report. */
export const ClientErrorReportSchema = z.object({
  message: z.string().trim().min(1).max(ERROR_LIMITS.message),
  stack: z.string().max(ERROR_LIMITS.stack).optional(),
  route: z.string().trim().min(1).max(ERROR_LIMITS.route),
  kind: z.enum(["error", "unhandledrejection", "boundary"]),
  digest: z.string().max(ERROR_LIMITS.digest).optional(),
});
export type ClientErrorReport = z.infer<typeof ClientErrorReportSchema>;

/** Admin triage update: at least one of status / admin_note. */
export const ErrorTicketUpdateSchema = z
  .object({
    status: z.enum(TICKET_STATUSES).optional(),
    admin_note: z.string().max(4000).nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.admin_note !== undefined, {
    message: "Nothing to update",
  });
export type ErrorTicketUpdate = z.infer<typeof ErrorTicketUpdateSchema>;

/** Query string of GET /api/admin/error-tickets. */
export const ErrorTicketListQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  source: z.enum(ERROR_SOURCES).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type ErrorTicketListQuery = z.infer<typeof ErrorTicketListQuerySchema>;

/**
 * Columns to write when an admin changes a ticket's status. Moving to
 * 'resolved' stamps who/when; any other status clears the stamp so a
 * reopened ticket does not look resolved.
 */
export function buildStatusUpdate(
  status: TicketStatus,
  adminId: string,
  now: Date = new Date()
): { status: TicketStatus; resolved_at: string | null; resolved_by: string | null } {
  if (status === "resolved") {
    return { status, resolved_at: now.toISOString(), resolved_by: adminId };
  }
  return { status, resolved_at: null, resolved_by: null };
}

/** Truncates to a max length without throwing on null/undefined. */
export function clip(value: string | null | undefined, max: number): string | null {
  if (value === null || value === undefined) return null;
  return value.length > max ? value.slice(0, max) : value;
}

// ---------------------------------------------------------------------------
// Shapes returned by the admin API (GET /api/admin/error-tickets[/id]).
// ---------------------------------------------------------------------------
export interface ErrorTicketListItem {
  id: string;
  source: ErrorSource;
  route: string | null;
  message: string;
  status: TicketStatus;
  occurrence_count: number;
  affected_user_count: number;
  reopened_count: number;
  first_seen_at: string;
  last_seen_at: string;
  admin_note: string | null;
}

export interface ErrorOccurrence {
  id: string;
  created_at: string;
  context: { [key: string]: JsonValue };
  user_id: string | null;
  profile: { full_name: string | null; email: string | null } | null;
}

export interface ErrorTicketDetail extends ErrorTicketListItem {
  fingerprint: string;
  stack: string | null;
  resolved_at: string | null;
  resolver: { full_name: string | null } | null;
  occurrences: ErrorOccurrence[];
}

export interface ErrorTicketListResponse {
  data: ErrorTicketListItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<TicketStatus, number>;
}

/** "il y a 5 min", "il y a 3 j" — compact French relative time for ticket lists. */
export function formatRelativeFr(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const diffSec = Math.max(0, Math.round((now.getTime() - then) / 1000));
  if (diffSec < 60) return "à l'instant";
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `il y a ${d} j`;
  return new Date(iso).toLocaleDateString("fr-FR");
}
