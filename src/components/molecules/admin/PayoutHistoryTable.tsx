import { PaginationBar } from "@/components/atoms/PaginationBar";
import { PAYOUT_HISTORY_PAGE_SIZE, PAYOUT_METHOD_LABELS } from "@/lib/constants/payouts";
import {
  RECEIPT_STATUS_LABELS,
  formatFcfa,
  type PayoutHistoryRow,
  type PayoutReceiptInput,
  type ReceiptStatus,
} from "@/lib/admin/payouts";
import { PayoutReceiptActions } from "@/components/molecules/admin/PayoutReceiptActions";
import { APP_TIME_ZONE } from "@/lib/dates";

interface PayoutHistoryTableProps {
  rows: PayoutHistoryRow[];
  total: number;
  page: number;
  onPageChange: (page: number) => void;
  /** Resolves to an error message, or null on success. */
  onRespond: (payoutId: string, input: PayoutReceiptInput) => Promise<string | null>;
}

const STATUS_BADGE: Record<ReceiptStatus, string> = {
  pending: "border-amber-600/60 bg-amber-900/20 text-amber-400",
  received: "border-emerald-600/60 bg-emerald-900/20 text-emerald-400",
  not_received: "border-red-600/60 bg-red-900/20 text-red-400",
};

const th =
  "px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-widest text-[var(--slate-500)]";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PayoutHistoryTable({
  rows,
  total,
  page,
  onPageChange,
  onRespond,
}: PayoutHistoryTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--slate-800)] bg-[var(--slate-900)]">
      <div className="border-b border-[var(--slate-800)] px-5 py-4">
        <p className="text-sm font-bold text-[var(--slate-200)]">Historique des règlements</p>
        <p className="text-xs text-[var(--slate-500)]">
          Chaque paiement effectué au développeur et les inscriptions qu&apos;il couvre.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--slate-800)]">
              <th className={th}>Date</th>
              <th className={`${th} text-right`}>Montant</th>
              <th className={th}>EO / EE</th>
              <th className={`${th} text-right`}>Inscriptions</th>
              <th className={th}>Moyen</th>
              <th className={th}>Référence</th>
              <th className={th}>Note</th>
              <th className={th}>Enregistré par</th>
              <th className={th}>Réception</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-5 py-8 text-center text-sm text-[var(--slate-500)]">
                  Aucun règlement enregistré pour l&apos;instant.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-[var(--slate-800)]/50 align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--slate-400)]">
                    {formatDateTime(row.created_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold tabular-nums text-[var(--slate-200)]">
                    {formatFcfa(row.amount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums">
                    <span className="text-emerald-400">{formatFcfa(row.eo_amount)}</span>
                    <span className="text-[var(--slate-500)]"> / </span>
                    <span className="text-blue-400">{formatFcfa(row.ee_amount)}</span>
                  </td>
                  <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--slate-300)]">
                    {row.payment_count}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--slate-300)]">
                    {PAYOUT_METHOD_LABELS[row.payment_method]}
                    <p className="text-[10px] text-[var(--slate-500)]">{row.payee_email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--slate-300)]">
                    {row.transaction_reference}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-xs text-[var(--slate-400)]">
                    {row.note ?? <span className="text-[var(--slate-600)]">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--slate-400)]">
                    {row.created_by_name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="space-y-2">
                      <span
                        className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[row.receipt_status]}`}
                      >
                        {RECEIPT_STATUS_LABELS[row.receipt_status]}
                      </span>
                      {row.receipt_updated_at && (
                        <p className="whitespace-nowrap text-[10px] text-[var(--slate-500)]">
                          {formatDateTime(row.receipt_updated_at)}
                          {row.receipt_updated_by_name ? ` · ${row.receipt_updated_by_name}` : ""}
                        </p>
                      )}
                      {row.receipt_comment && (
                        <p className="max-w-[14rem] text-[11px] text-[var(--slate-400)]">
                          « {row.receipt_comment} »
                        </p>
                      )}
                      {row.can_respond && (
                        <PayoutReceiptActions
                          status={row.receipt_status}
                          onRespond={(input) => onRespond(row.id, input)}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 pb-3">
        <PaginationBar
          total={total}
          page={page}
          pageSize={PAYOUT_HISTORY_PAGE_SIZE}
          onPageChange={onPageChange}
        />
      </div>
    </div>
  );
}
