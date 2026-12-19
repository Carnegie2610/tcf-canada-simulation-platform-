import Link from "next/link";
import type { PendingPlanOrder } from "@/lib/student/access";
import { formatFcfa, orderPlanLabels, orderWhatsAppUrl } from "@/lib/student/orderMessage";

interface PlanStatusBannerProps {
  pendingOrder: PendingPlanOrder | null;
  /** True when neither skill can start a new simulation. */
  locked: boolean;
}

/** Dashboard banner: open order to pay, or an invitation to pick a plan. */
export function PlanStatusBanner({ pendingOrder, locked }: PlanStatusBannerProps) {
  if (pendingOrder) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-white)]">
            ⏳ Commande {pendingOrder.reference} en attente — {formatFcfa(pendingOrder.amount)}
          </p>
          <p className="text-xs text-[var(--slate-400)]">
            {orderPlanLabels(pendingOrder).join(" + ")}. Vos simulations seront débloquées dès la
            confirmation de votre paiement.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={orderWhatsAppUrl(pendingOrder)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Payer via WhatsApp
          </a>
          <Link
            href="/dashboard/plans"
            className="rounded-lg border border-[var(--slate-700)] bg-[var(--slate-800)] px-4 py-2 text-center text-sm font-medium text-[var(--slate-200)] hover:bg-[var(--slate-700)]"
          >
            Détails
          </Link>
        </div>
      </div>
    );
  }

  if (!locked) return null;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-blue-500/40 bg-blue-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-[var(--brand-white)]">🔒 Vos simulations sont verrouillées</p>
        <p className="text-xs text-[var(--slate-400)]">
          Découvrez toutes les simulations, puis choisissez un forfait pour commencer à vous entraîner.
        </p>
      </div>
      <Link
        href="/dashboard/plans"
        className="rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-center text-sm font-semibold text-white hover:brightness-110"
      >
        Choisir un forfait
      </Link>
    </div>
  );
}
