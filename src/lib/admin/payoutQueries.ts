import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  computeOutstanding,
  computeReceiptSummary,
  toPayoutHistoryRows,
  toReceiptSummaryRows,
  type PayoutViewer,
  type ReceiptSummary,
  toPayoutPaymentRows,
  type PayoutHistoryRow,
  type PayoutOverview,
  type PayoutPaymentRow,
} from "@/lib/admin/payouts";
import { PAYOUT_HISTORY_PAGE_SIZE } from "@/lib/constants/payouts";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

// PostgREST caps a response at 1000 rows by default; page through so the
// outstanding set is never silently truncated (settle_commissions() would then
// reject the payout as "payments_changed" anyway, but the card would be wrong).
const FETCH_CHUNK = 1000;

export type { PayoutOverview };

async function fetchUnsettledPayments(admin: AdminClient): Promise<PayoutPaymentRow[]> {
  const rows: PayoutPaymentRow[] = [];
  for (let from = 0; ; from += FETCH_CHUNK) {
    const { data, error } = await admin
      .from("payments")
      .select("id, plan, commission, payment_status, payout_id, created_at")
      .eq("payment_status", "confirmed")
      .is("payout_id", null)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + FETCH_CHUNK - 1);

    if (error) throw new Error(`unsettled_payments_query_failed: ${error.message}`);
    const chunk: unknown[] = data ?? [];
    rows.push(...toPayoutPaymentRows(chunk));
    if (chunk.length < FETCH_CHUNK) return rows;
  }
}

/** Payouts the payee hasn't confirmed yet (pending or reported "not received"). */
async function fetchReceiptSummary(
  admin: AdminClient,
  viewer: PayoutViewer | null
): Promise<ReceiptSummary> {
  const rows = [];
  for (let from = 0; ; from += FETCH_CHUNK) {
    const { data, error } = await admin
      .from("commission_payouts")
      .select("amount, payee_email, created_by, receipt_status")
      .neq("receipt_status", "received")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + FETCH_CHUNK - 1);

    if (error) throw new Error(`receipt_summary_query_failed: ${error.message}`);
    const chunk: unknown[] = data ?? [];
    rows.push(...toReceiptSummaryRows(chunk));
    if (chunk.length < FETCH_CHUNK) return computeReceiptSummary(rows, viewer);
  }
}

async function fetchPayoutHistory(
  admin: AdminClient,
  page: number,
  viewer: PayoutViewer | null
): Promise<{ rows: PayoutHistoryRow[]; total: number }> {
  const from = (page - 1) * PAYOUT_HISTORY_PAGE_SIZE;
  const { data, error, count } = await admin
    .from("commission_payouts")
    .select(
      "id, created_at, amount, eo_amount, ee_amount, payment_count, payee_email, payment_method, transaction_reference, note, period_start, period_end, created_by, receipt_status, receipt_comment, receipt_updated_at, " +
        "creator:profiles!commission_payouts_created_by_fkey(full_name), " +
        "responder:profiles!commission_payouts_receipt_updated_by_fkey(full_name)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, from + PAYOUT_HISTORY_PAGE_SIZE - 1);

  if (error) throw new Error(`payout_history_query_failed: ${error.message}`);
  const raw: unknown[] = data ?? [];
  return { rows: toPayoutHistoryRows(raw, viewer), total: count ?? 0 };
}

/**
 * Outstanding commission, payouts awaiting confirmation and one page of payout
 * history, for the page and the API. `viewer` decides which rows show the
 * "J'ai bien reçu" / "Pas reçu" buttons.
 */
export async function loadPayoutOverview(
  admin: AdminClient,
  page = 1,
  viewer: PayoutViewer | null = null
): Promise<PayoutOverview> {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const [payments, receipts, history] = await Promise.all([
    fetchUnsettledPayments(admin),
    fetchReceiptSummary(admin, viewer),
    fetchPayoutHistory(admin, safePage, viewer),
  ]);
  return {
    outstanding: computeOutstanding(payments),
    receipts,
    history: history.rows,
    historyTotal: history.total,
    historyPage: safePage,
  };
}
