"use client";

import { useCallback, useState } from "react";
import { Spinner } from "@/components/atoms/Loader";
import { SettlePayoutModal } from "@/components/molecules/admin/SettlePayoutModal";
import { PayoutHistoryTable } from "@/components/molecules/admin/PayoutHistoryTable";
import {
  describeOutstandingPeriod,
  formatFcfa,
  type PayoutOverview,
  type PayoutReceiptInput,
} from "@/lib/admin/payouts";

interface CommissionPayoutPanelProps {
  initialOverview: PayoutOverview;
}

/**
 * "Montant à régler": what is still owed to the developer (unsettled EO 30% +
 * EE 35% principal commission), a "Payer maintenant" flow that records the
 * payout, and the history of past payouts.
 */
export function CommissionPayoutPanel({ initialOverview }: CommissionPayoutPanelProps) {
  const [overview, setOverview] = useState<PayoutOverview>(initialOverview);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Open straight away when the viewer has payouts to confirm.
  const [historyOpen, setHistoryOpen] = useState(
    initialOverview.receipts.awaitingViewerCount > 0
  );

  const refresh = useCallback(async (page: number): Promise<PayoutOverview | null> => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/commissions/payouts?page=${page}`, { cache: "no-store" });
      if (!res.ok) {
        setLoadError("Impossible de charger les règlements. Réessayez.");
        return null;
      }
      const next = (await res.json()) as PayoutOverview;
      setOverview(next);
      return next;
    } catch {
      setLoadError("Connexion impossible. Vérifiez votre réseau.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleOpen() {
    setNotice(null);
    // Re-read first so the modal shows exactly what is owed right now.
    const fresh = await refresh(overview.historyPage);
    if (!fresh) return;
    if (fresh.outstanding.total > 0) setModalOpen(true);
    else setNotice("Tout est déjà réglé.");
  }

  async function handleSettled() {
    const paid = overview.outstanding.total;
    setModalOpen(false);
    await refresh(1);
    setNotice(`Règlement de ${formatFcfa(paid)} enregistré.`);
  }

  async function handleRespond(payoutId: string, input: PayoutReceiptInput): Promise<string | null> {
    try {
      const res = await fetch(
        `/api/admin/commissions/payouts/${payoutId}/receipt?page=${overview.historyPage}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        }
      );
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json && typeof json.error === "string"
            ? json.error
            : "La réponse n'a pas pu être enregistrée.";
        // Someone else may have answered meanwhile: show the current state.
        if (res.status === 409) await refresh(overview.historyPage);
        return message;
      }
      if (typeof json === "object" && json !== null && "outstanding" in json) {
        setOverview(json as PayoutOverview);
      } else {
        await refresh(overview.historyPage);
      }
      setNotice(input.status === "received" ? "Réception confirmée." : "Problème signalé.");
      return null;
    } catch {
      return "Connexion impossible. Vérifiez votre réseau.";
    }
  }

  const { outstanding, receipts } = overview;
  const isUpToDate = outstanding.total <= 0;

  return (
    // A fragment, not a wrapper: placed in the commissions page's two-column row,
    // the card is the cell beside "Chiffre d'Affaires Total" and the history
    // spans the whole row underneath.
    <>
      <section
        aria-labelledby="outstanding-title"
        className={`rounded-2xl border-2 p-6 ${
          isUpToDate
            ? "border-emerald-700/50 bg-emerald-950/20"
            : "border-amber-600/60 bg-amber-950/20"
        }`}
      >
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between lg:flex-col lg:items-start lg:justify-start">
          <div className="space-y-2">
            <p
              id="outstanding-title"
              className="text-sm font-semibold uppercase tracking-wide text-[var(--slate-400)]"
            >
              Montant à régler
            </p>
            <p className="text-5xl font-extrabold tabular-nums text-[var(--slate-200)]">
              {formatFcfa(outstanding.total)}
            </p>
            <p className="text-xs text-[var(--slate-500)]">
              Commissions principales dues au développeur, non encore réglées.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-xs tabular-nums">
              <span className="rounded-lg border border-emerald-700/50 bg-emerald-900/20 px-2.5 py-1 text-[var(--slate-300)]">
                EO (30 %) <span className="font-semibold text-emerald-400">{formatFcfa(outstanding.eoAmount)}</span>
              </span>
              <span className="rounded-lg border border-blue-700/50 bg-blue-900/20 px-2.5 py-1 text-[var(--slate-300)]">
                EE (35 %) <span className="font-semibold text-blue-400">{formatFcfa(outstanding.eeAmount)}</span>
              </span>
            </div>
            <p className="text-xs font-medium text-[var(--slate-400)]">
              {describeOutstandingPeriod(outstanding.paymentCount, outstanding.oldestUnsettledAt)}
            </p>
            {receipts.pendingCount > 0 && (
              <p className="text-xs font-medium tabular-nums text-amber-400">
                En attente de confirmation : {formatFcfa(receipts.pendingAmount)} ({receipts.pendingCount}{" "}
                règlement{receipts.pendingCount > 1 ? "s" : ""})
              </p>
            )}
            {receipts.notReceivedCount > 0 && (
              <p className="text-xs font-semibold tabular-nums text-red-400">
                Signalé non reçu : {formatFcfa(receipts.notReceivedAmount)} ({receipts.notReceivedCount}{" "}
                règlement{receipts.notReceivedCount > 1 ? "s" : ""})
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-2 md:items-end lg:items-start">
            {isUpToDate ? (
              <span className="rounded-lg border border-emerald-600/60 bg-emerald-900/30 px-4 py-2 text-sm font-semibold text-emerald-400">
                À jour ✓
              </span>
            ) : (
              <button
                type="button"
                onClick={handleOpen}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/30 transition-colors hover:bg-emerald-500 disabled:opacity-60"
              >
                {loading && <Spinner size="sm" />}
                Payer maintenant
              </button>
            )}
            {notice && <p className="text-xs font-medium text-emerald-400">{notice}</p>}
            {loadError && <p className="text-xs text-red-400">{loadError}</p>}
          </div>
        </div>
      </section>

      <div className="space-y-4 lg:col-span-2">
        {receipts.awaitingViewerCount > 0 && (
          <div
            role="status"
            className="rounded-xl border border-amber-600/60 bg-amber-950/20 px-5 py-3 text-sm text-amber-300"
          >
            {receipts.awaitingViewerCount === 1
              ? "Un paiement vous a été envoyé : vérifiez votre compte puis confirmez sa réception ci-dessous."
              : `${receipts.awaitingViewerCount} paiements vous ont été envoyés : vérifiez votre compte puis confirmez leur réception ci-dessous.`}
          </div>
        )}
        <button
          type="button"
          onClick={() => setHistoryOpen((o) => !o)}
          aria-expanded={historyOpen}
          className="flex items-center gap-2 text-xs font-semibold text-[var(--slate-400)] transition-colors hover:text-[var(--slate-200)]"
        >
          <span className={`inline-block transition-transform ${historyOpen ? "rotate-90" : ""}`}>▸</span>
          {historyOpen ? "Masquer" : "Voir"} l&apos;historique des règlements ({overview.historyTotal})
        </button>

        {historyOpen && (
          <PayoutHistoryTable
            rows={overview.history}
            total={overview.historyTotal}
            page={overview.historyPage}
            onPageChange={(p) => void refresh(p)}
            onRespond={handleRespond}
          />
        )}
      </div>

      {modalOpen && (
        <SettlePayoutModal
          outstanding={outstanding}
          onCancel={() => setModalOpen(false)}
          onSettled={handleSettled}
          onRefresh={async () => {
            await refresh(overview.historyPage);
          }}
        />
      )}
    </>
  );
}
