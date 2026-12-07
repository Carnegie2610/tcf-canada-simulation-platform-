"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/atoms/Loader";
import {
  DEVELOPER_PAYOUT_EMAIL,
  PAYOUT_METHODS,
  PAYOUT_METHOD_LABELS,
  type PayoutMethod,
} from "@/lib/constants/payouts";
import { SettleCommissionsSchema, formatFcfa, type OutstandingCommission } from "@/lib/admin/payouts";

interface SettlePayoutModalProps {
  outstanding: OutstandingCommission;
  onCancel: () => void;
  /** Called after the payout was recorded. */
  onSettled: () => void;
  /** Re-reads the outstanding amount (after a "payments changed" conflict). */
  onRefresh: () => Promise<void>;
}

const FIELD_ERRORS: Record<string, string> = {
  payeeEmail: "Adresse e-mail invalide.",
  transactionReference: "La référence de transaction est obligatoire (100 caractères max).",
  note: "La note ne peut pas dépasser 500 caractères.",
  paymentMethod: "Choisissez un moyen de paiement.",
};

const inputClass =
  "w-full rounded-lg border border-[var(--slate-700)] bg-[var(--slate-800)] px-3 py-2 text-sm text-[var(--slate-200)] placeholder-[var(--slate-500)] focus:border-blue-600 focus:outline-none disabled:opacity-60";

export function SettlePayoutModal({ outstanding, onCancel, onSettled, onRefresh }: SettlePayoutModalProps) {
  const [payeeEmail, setPayeeEmail] = useState(DEVELOPER_PAYOUT_EMAIL);
  const [paymentMethod, setPaymentMethod] = useState<PayoutMethod>("mtn_momo");
  const [transactionReference, setTransactionReference] = useState("");
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, submitting]);

  async function handleConfirm() {
    setError(null);
    setIsConflict(false);

    const parsed = SettleCommissionsSchema.safeParse({
      amount: outstanding.total,
      paymentIds: outstanding.paymentIds,
      payeeEmail,
      paymentMethod,
      transactionReference,
      note,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (FIELD_ERRORS[key]) next[key] = FIELD_ERRORS[key];
      }
      setFieldErrors(next);
      if (Object.keys(next).length === 0) {
        setError("Le montant à régler n'est pas valide. Rafraîchissez la page.");
      }
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/commissions/payouts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (res.ok) {
        onSettled();
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
      setError(body?.error ?? "Le règlement n'a pas pu être enregistré.");
      setIsConflict(body?.code === "payments_changed");
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
      setError(null);
      setIsConflict(false);
    } finally {
      setRefreshing(false);
    }
  }

  const busy = submitting || refreshing;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 px-4 py-8 backdrop-blur-sm"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settle-payout-title"
        className="w-full max-w-lg rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="settle-payout-title" className="font-display text-lg font-bold text-[var(--slate-200)]">
          Régler les commissions
        </h2>
        <p className="mt-1 text-sm text-[var(--slate-400)]">
          Enregistrez le paiement effectué au développeur. Les inscriptions concernées seront
          marquées comme réglées.
        </p>

        {/* Amount — read-only, comes from the outstanding computation */}
        <div className="mt-5 rounded-xl border border-[var(--slate-700)] bg-[var(--slate-950)]/40 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--slate-500)]">
            Montant à payer
          </p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-[var(--slate-200)]">
            {formatFcfa(outstanding.total)}
          </p>
          <p className="mt-1 text-xs tabular-nums text-[var(--slate-400)]">
            EO (30 %) <span className="font-semibold text-emerald-400">{formatFcfa(outstanding.eoAmount)}</span>
            {" · "}
            EE (35 %) <span className="font-semibold text-blue-400">{formatFcfa(outstanding.eeAmount)}</span>
            {" · "}
            {outstanding.paymentCount} paiement{outstanding.paymentCount > 1 ? "s" : ""}
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--slate-300)]">E-mail du bénéficiaire</span>
            <input
              type="email"
              value={payeeEmail}
              onChange={(e) => setPayeeEmail(e.target.value)}
              disabled={busy}
              className={inputClass}
              autoComplete="off"
            />
            {fieldErrors.payeeEmail && <span className="text-xs text-red-400">{fieldErrors.payeeEmail}</span>}
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--slate-300)]">Moyen de paiement</span>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PayoutMethod)}
              disabled={busy}
              className={inputClass}
            >
              {PAYOUT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYOUT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
            {fieldErrors.paymentMethod && (
              <span className="text-xs text-red-400">{fieldErrors.paymentMethod}</span>
            )}
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--slate-300)]">
              Référence de la transaction <span className="text-red-400">*</span>
            </span>
            <input
              type="text"
              value={transactionReference}
              onChange={(e) => setTransactionReference(e.target.value)}
              disabled={busy}
              maxLength={100}
              placeholder="Ex. : MP241207.1532.A12345"
              className={inputClass}
              autoFocus
            />
            {fieldErrors.transactionReference && (
              <span className="text-xs text-red-400">{fieldErrors.transactionReference}</span>
            )}
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--slate-300)]">
              Note de règlement <span className="font-normal text-[var(--slate-500)]">(facultatif)</span>
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={busy}
              maxLength={500}
              rows={3}
              placeholder="Ex. : Règlement des inscriptions de la semaine"
              className={`${inputClass} resize-none`}
            />
            {fieldErrors.note && <span className="text-xs text-red-400">{fieldErrors.note}</span>}
          </label>
        </div>

        {error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2">
            <p className="text-sm text-red-400">{error}</p>
            {isConflict && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={busy}
                className="flex items-center gap-1.5 rounded-md border border-red-500/40 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50"
              >
                {refreshing && <Spinner size="xs" />}
                Rafraîchir
              </button>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-[var(--slate-700)] px-4 py-2 text-sm font-medium text-[var(--slate-300)] transition-colors hover:text-[var(--slate-200)] disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy || outstanding.total <= 0}
            aria-busy={submitting}
            className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting && <Spinner size="sm" />}
            {submitting ? "Enregistrement…" : "Confirmer le paiement"}
          </button>
        </div>
      </div>
    </div>
  );
}
