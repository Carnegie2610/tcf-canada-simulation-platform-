import { z } from "zod";
import { getPlanMeta } from "@/lib/plans";
import { PAYOUT_METHODS, type PayoutMethod } from "@/lib/constants/payouts";
import { APP_TIME_ZONE } from "@/lib/dates";

/** The payment columns needed to work out what is still owed. */
export interface PayoutPaymentRow {
  id: string;
  plan: string;
  /** NUMERIC(10,2) comes back from PostgREST as a number or a numeric string. */
  commission: number | string;
  payment_status: string;
  payout_id: string | null;
  created_at: string;
}

export interface OutstandingCommission {
  /** Principal commission on Expression Orale packs (30%). */
  eoAmount: number;
  /** Principal commission on Expression Écrite + Mix packs (35%). */
  eeAmount: number;
  total: number;
  paymentCount: number;
  /** Exactly the payments the "Payer maintenant" modal will settle. */
  paymentIds: string[];
  /** created_at of the oldest unsettled payment, or null when nothing is owed. */
  oldestUnsettledAt: string | null;
}

/** Same rule as the rest of the commissions page: only PLAN_EO_* is EO; Mix counts as EE. */
export function isEoCommissionPlan(plan: string): boolean {
  return getPlanMeta(plan).skillType === "eo";
}

/** A payment counts toward the next payout when it is confirmed and not yet settled. */
export function isOutstanding(row: Pick<PayoutPaymentRow, "payment_status" | "payout_id">): boolean {
  return row.payment_status === "confirmed" && row.payout_id === null;
}

/** Works out what is still owed from payment rows (rows that don't qualify are ignored). */
export function computeOutstanding(rows: readonly PayoutPaymentRow[]): OutstandingCommission {
  let eoAmount = 0;
  let eeAmount = 0;
  const paymentIds: string[] = [];
  let oldestUnsettledAt: string | null = null;

  for (const row of rows) {
    if (!isOutstanding(row)) continue;
    const commission = Number(row.commission);
    if (!Number.isFinite(commission)) continue;

    if (isEoCommissionPlan(row.plan)) eoAmount += commission;
    else eeAmount += commission;

    paymentIds.push(row.id);
    if (oldestUnsettledAt === null || new Date(row.created_at) < new Date(oldestUnsettledAt)) {
      oldestUnsettledAt = row.created_at;
    }
  }

  return {
    eoAmount,
    eeAmount,
    total: eoAmount + eeAmount,
    paymentCount: paymentIds.length,
    paymentIds,
    oldestUnsettledAt,
  };
}

/** Body of POST /api/admin/commissions/payouts. */
export const SettleCommissionsSchema = z.object({
  amount: z.number().int().positive(),
  paymentIds: z.array(z.string().uuid()).min(1).max(5000),
  payeeEmail: z.string().trim().toLowerCase().email().max(255),
  paymentMethod: z.enum(PAYOUT_METHODS),
  transactionReference: z.string().trim().min(1).max(100),
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export type SettleCommissionsInput = z.infer<typeof SettleCommissionsSchema>;

export const RECEIPT_STATUSES = ["pending", "received", "not_received"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  pending: "En attente de confirmation",
  received: "Reçu",
  not_received: "Signalé non reçu",
};

/** The signed-in super admin looking at the page. */
export interface PayoutViewer {
  userId: string;
  email: string | null;
}

/**
 * Only the person who receives the money may answer: their sign-in email must be
 * the payee email, and they must not be the admin who recorded the payout.
 * A "received" payout is final; a "not received" one can still turn into "received".
 * respond_to_payout() enforces the same rule in the database.
 */
export function canRespondToPayout(
  payout: { payee_email: string; created_by: string | null; receipt_status: ReceiptStatus },
  viewer: PayoutViewer | null
): boolean {
  if (!viewer?.email) return false;
  if (payout.receipt_status === "received") return false;
  if (payout.created_by === viewer.userId) return false;
  return viewer.email.trim().toLowerCase() === payout.payee_email.trim().toLowerCase();
}

/** Body of POST /api/admin/commissions/payouts/[id]/receipt. */
export const PayoutReceiptSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("received"),
    comment: z.string().trim().max(500).optional(),
  }),
  z.object({
    status: z.literal("not_received"),
    comment: z.string().trim().min(1).max(500),
  }),
]);

export type PayoutReceiptInput = z.infer<typeof PayoutReceiptSchema>;

export type ReceiptErrorCode =
  | "not_payee"
  | "already_answered"
  | "payout_not_found"
  | "comment_required"
  | "forbidden"
  | "unknown";

/** Maps respond_to_payout() failures to an HTTP status, a stable code and a French message. */
export function mapReceiptError(message: string | undefined): {
  status: number;
  code: ReceiptErrorCode;
  error: string;
} {
  if (message?.includes("not_payee")) {
    return {
      status: 403,
      code: "not_payee",
      error: "Seul le destinataire du paiement peut confirmer sa réception.",
    };
  }
  if (message?.includes("already_answered")) {
    return { status: 409, code: "already_answered", error: "Ce paiement a déjà reçu une réponse." };
  }
  if (message?.includes("payout_not_found")) {
    return { status: 404, code: "payout_not_found", error: "Règlement introuvable." };
  }
  if (message?.includes("comment_required")) {
    return {
      status: 400,
      code: "comment_required",
      error: "Expliquez ce qui ne va pas (montant, référence…).",
    };
  }
  if (message?.includes("forbidden")) {
    return { status: 403, code: "forbidden", error: "Action réservée au super administrateur." };
  }
  return { status: 500, code: "unknown", error: "La réponse n'a pas pu être enregistrée." };
}

/** Totals of payouts still awaiting the payee's answer, for the "Montant à régler" card. */
export interface ReceiptSummary {
  pendingAmount: number;
  pendingCount: number;
  notReceivedAmount: number;
  notReceivedCount: number;
  /** Payouts the current viewer is expected to answer. */
  awaitingViewerCount: number;
}

export const EMPTY_RECEIPT_SUMMARY: ReceiptSummary = {
  pendingAmount: 0,
  pendingCount: 0,
  notReceivedAmount: 0,
  notReceivedCount: 0,
  awaitingViewerCount: 0,
};

export interface ReceiptSummaryRow {
  amount: number;
  payee_email: string;
  created_by: string | null;
  receipt_status: ReceiptStatus;
}

export function computeReceiptSummary(
  rows: readonly ReceiptSummaryRow[],
  viewer: PayoutViewer | null
): ReceiptSummary {
  const summary = { ...EMPTY_RECEIPT_SUMMARY };
  for (const row of rows) {
    if (row.receipt_status === "pending") {
      summary.pendingAmount += row.amount;
      summary.pendingCount += 1;
    } else if (row.receipt_status === "not_received") {
      summary.notReceivedAmount += row.amount;
      summary.notReceivedCount += 1;
    }
    if (canRespondToPayout(row, viewer)) summary.awaitingViewerCount += 1;
  }
  return summary;
}

const ReceiptSummaryDbRowSchema = z.object({
  amount: z.union([z.number(), z.string()]).transform((v) => Number(v)),
  payee_email: z.string(),
  created_by: z.string().nullable(),
  receipt_status: z.enum(RECEIPT_STATUSES),
});

export function toReceiptSummaryRows(raw: readonly unknown[]): ReceiptSummaryRow[] {
  const rows: ReceiptSummaryRow[] = [];
  for (const item of raw) {
    const parsed = ReceiptSummaryDbRowSchema.safeParse(item);
    if (parsed.success) rows.push(parsed.data);
  }
  return rows;
}

/** A row of the "Historique des règlements" table. */
export interface PayoutHistoryRow {
  id: string;
  created_at: string;
  amount: number;
  eo_amount: number;
  ee_amount: number;
  payment_count: number;
  payee_email: string;
  payment_method: PayoutMethod;
  transaction_reference: string;
  note: string | null;
  period_start: string;
  period_end: string;
  created_by: string | null;
  created_by_name: string | null;
  receipt_status: ReceiptStatus;
  receipt_comment: string | null;
  receipt_updated_at: string | null;
  receipt_updated_by_name: string | null;
  /** True when the current viewer may click "J'ai bien reçu" / "Pas reçu". */
  can_respond: boolean;
}

/** Outstanding commission + one page of payout history (page props and GET response). */
export interface PayoutOverview {
  outstanding: OutstandingCommission;
  receipts: ReceiptSummary;
  history: PayoutHistoryRow[];
  historyTotal: number;
  historyPage: number;
}

const numeric = z.union([z.number(), z.string()]).transform((v) => Number(v));

const ProfileEmbedSchema = z
  .union([
    z.object({ full_name: z.string().nullable() }),
    z.array(z.object({ full_name: z.string().nullable() })),
  ])
  .nullable()
  .optional();

/** Validates a commission_payouts row (with its `creator:profiles(full_name)` embed). */
const PayoutDbRowSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  amount: numeric,
  eo_amount: numeric,
  ee_amount: numeric,
  payment_count: numeric,
  payee_email: z.string(),
  payment_method: z.enum(PAYOUT_METHODS),
  transaction_reference: z.string(),
  note: z.string().nullable(),
  period_start: z.string(),
  period_end: z.string(),
  created_by: z.string().nullable(),
  receipt_status: z.enum(RECEIPT_STATUSES),
  receipt_comment: z.string().nullable(),
  receipt_updated_at: z.string().nullable(),
  creator: ProfileEmbedSchema,
  responder: ProfileEmbedSchema,
});

function embedName(embed: z.infer<typeof ProfileEmbedSchema>): string | null {
  const row = Array.isArray(embed) ? embed[0] : embed;
  return row?.full_name ?? null;
}

/** Maps raw rows from Supabase to history rows, dropping any row that doesn't validate. */
export function toPayoutHistoryRows(
  raw: readonly unknown[],
  viewer: PayoutViewer | null = null
): PayoutHistoryRow[] {
  const rows: PayoutHistoryRow[] = [];
  for (const item of raw) {
    const parsed = PayoutDbRowSchema.safeParse(item);
    if (!parsed.success) continue;
    const { creator, responder, ...rest } = parsed.data;
    rows.push({
      ...rest,
      created_by_name: embedName(creator),
      receipt_updated_by_name: embedName(responder),
      can_respond: canRespondToPayout(rest, viewer),
    });
  }
  return rows;
}

/** Validates the payment rows used for the outstanding computation. */
const PayoutPaymentDbRowSchema = z.object({
  id: z.string(),
  plan: z.string(),
  commission: z.union([z.number(), z.string()]),
  payment_status: z.string(),
  payout_id: z.string().nullable(),
  created_at: z.string(),
});

export function toPayoutPaymentRows(raw: readonly unknown[]): PayoutPaymentRow[] {
  const rows: PayoutPaymentRow[] = [];
  for (const item of raw) {
    const parsed = PayoutPaymentDbRowSchema.safeParse(item);
    if (parsed.success) rows.push(parsed.data);
  }
  return rows;
}

/** "12 500 F CFA" — same wording as the rest of the commissions page. */
export function formatFcfa(amount: number): string {
  return `${Math.round(amount).toLocaleString("fr-FR")} F CFA`;
}

/** "3 inscriptions depuis le 02/12/2026" for the outstanding card. */
export function describeOutstandingPeriod(
  paymentCount: number,
  oldestUnsettledAt: string | null
): string {
  if (paymentCount === 0 || !oldestUnsettledAt) return "Aucune inscription en attente de règlement";
  const date = new Date(oldestUnsettledAt).toLocaleDateString("fr-FR", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${paymentCount} inscription${paymentCount > 1 ? "s" : ""} depuis le ${date}`;
}

export type SettleErrorCode =
  | "duplicate_reference"
  | "payments_changed"
  | "non_integer_amount"
  | "forbidden"
  | "unknown";

/** Maps settle_commissions() failures to an HTTP status, a stable code and a French message. */
export function mapSettleError(
  message: string | undefined,
  pgCode?: string
): { status: number; code: SettleErrorCode; error: string } {
  if (pgCode === "23505" || message?.includes("commission_payouts_reference_unique")) {
    return {
      status: 409,
      code: "duplicate_reference",
      error: "Cette référence de transaction a déjà été enregistrée.",
    };
  }
  if (message?.includes("payments_changed") || message?.includes("nothing_to_settle")) {
    return {
      status: 409,
      code: "payments_changed",
      error: "De nouveaux paiements ont été enregistrés, veuillez rafraîchir.",
    };
  }
  if (message?.includes("non_integer_amount")) {
    return {
      status: 422,
      code: "non_integer_amount",
      error: "Un montant de commission n'est pas un nombre entier de F CFA : vérifiez les paiements.",
    };
  }
  if (message?.includes("forbidden")) {
    return { status: 403, code: "forbidden", error: "Action réservée au super administrateur." };
  }
  return { status: 500, code: "unknown", error: "Le règlement n'a pas pu être enregistré." };
}
