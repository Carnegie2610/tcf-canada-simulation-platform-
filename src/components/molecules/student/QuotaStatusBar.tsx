import Link from "next/link";
import { APP_TIME_ZONE } from "@/lib/dates";

interface QuotaStatusBarProps {
  used: number;
  total: number;
  /** NULL when the student has no pack yet (fresh sign-up). */
  expiresAt: string | null;
}

export function QuotaStatusBar({ used, total, expiresAt }: QuotaStatusBarProps) {
  if (!expiresAt || total <= 0) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-white)]">🔒 Aucun forfait actif</p>
          <p className="text-xs text-[var(--slate-400)]">
            Parcourez les simulations ci-dessous, puis choisissez un forfait pour les débloquer.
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

  const pct = Math.min(100, (used / total) * 100);
  const isNearLimit = pct >= 80;
  const isExpired = new Date(expiresAt).getTime() <= Date.now();

  const expiryDate = new Date(expiresAt).toLocaleDateString("fr-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-[var(--brand-white)]">
          {used} / {total} simulations utilisées
        </span>
        <span className="text-xs text-[var(--slate-500)]">
          {isExpired ? "Expiré le" : "Expire le"} {expiryDate}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-[var(--slate-800)]">
        <div
          className={`h-2 rounded-full transition-all ${isNearLimit ? "bg-[var(--brand-red)]" : "bg-[var(--blue-500)]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {(isNearLimit || isExpired) && (
        <p className="mt-2 text-xs text-[var(--brand-red)]">
          {isExpired ? "Votre forfait a expiré." : "Vous approchez de votre limite de simulations."}{" "}
          <Link href="/dashboard/plans" className="font-semibold underline">
            Choisir un forfait
          </Link>
        </p>
      )}
    </div>
  );
}
