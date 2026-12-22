"use client";

import { useState } from "react";
import { Spinner } from "@/components/atoms/Loader";
import type { PayoutReceiptInput, ReceiptStatus } from "@/lib/admin/payouts";

interface PayoutReceiptActionsProps {
  status: ReceiptStatus;
  /** Resolves to an error message, or null on success. */
  onRespond: (input: PayoutReceiptInput) => Promise<string | null>;
}

/**
 * "J'ai bien reçu" / "Pas reçu" for the payee of a payout. "Pas reçu" asks for
 * a short explanation first; once reported, only "J'ai bien reçu" stays (for
 * money that arrives late).
 */
export function PayoutReceiptActions({ status, onRespond }: PayoutReceiptActionsProps) {
  const [mode, setMode] = useState<"idle" | "reporting">("idle");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(input: PayoutReceiptInput) {
    setBusy(true);
    setError(null);
    const message = await onRespond(input);
    setBusy(false);
    if (message) setError(message);
  }

  if (mode === "reporting") {
    const trimmed = comment.trim();
    return (
      <div className="w-56 space-y-2">
        <label className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--slate-400)]">
          Qu&apos;est-ce qui ne va pas ?
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Ex. : rien reçu sur mon compte Orange Money"
            className="mt-1 w-full rounded-lg border border-[var(--slate-700)] bg-[var(--slate-950)] px-2 py-1.5 text-xs font-normal normal-case tracking-normal text-[var(--slate-200)] outline-none focus:border-red-500"
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || trimmed.length === 0}
            onClick={() => void submit({ status: "not_received", comment: trimmed })}
            className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {busy && <Spinner size="sm" />}
            Signaler
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setMode("idle");
              setError(null);
            }}
            className="rounded-lg border border-[var(--slate-700)] px-3 py-1.5 text-xs text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
          >
            Annuler
          </button>
        </div>
        {error && <p className="text-[11px] text-red-400">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit({ status: "received" })}
          className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {busy && <Spinner size="sm" />}
          J&apos;ai bien reçu
        </button>
        {status === "pending" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode("reporting")}
            className="whitespace-nowrap rounded-lg border border-red-700/60 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-950/40 disabled:opacity-50"
          >
            Pas reçu
          </button>
        )}
      </div>
      {error && <p className="text-[11px] text-red-400">{error}</p>}
    </div>
  );
}
