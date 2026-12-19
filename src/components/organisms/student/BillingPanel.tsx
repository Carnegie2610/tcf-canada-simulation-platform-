import Link from "next/link";
import { SupportTicketForm } from "@/components/molecules/student/SupportTicketForm";
import { SignOutButton } from "@/components/molecules/student/SignOutButton";
import type { AdminProfile } from "@/lib/admin/types";
import { getPlanMeta } from "@/lib/plans";
import { APP_TIME_ZONE } from "@/lib/dates";

interface BillingPanelProps {
  profile: AdminProfile;
}

function QuotaBar({ label, quota, remaining }: { label: string; quota: number; remaining: number }) {
  const used = quota - remaining;
  const pct = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-[var(--slate-400)]">{label}</span>
        <span className="text-sm font-semibold text-[var(--brand-white)]">
          {used} / {quota}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-[var(--slate-800)]">
        <div
          className={`h-2 rounded-full transition-all ${pct >= 80 ? "bg-[var(--brand-red)]" : "bg-[var(--blue-500)]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-[var(--slate-600)]">
        {remaining} simulation{remaining !== 1 ? "s" : ""} restante{remaining !== 1 ? "s" : ""}
      </p>
    </div>
  );
}

export function BillingPanel({ profile }: BillingPanelProps) {
  // Since self-service sign-up, a student may have no pack yet (quotas 0, no
  // expiry) until their first plan order is confirmed.
  const eeQuota = profile.ee_simulations_quota ?? 0;
  const eeRemaining = profile.ee_simulations_remaining ?? 0;
  const eoQuota = profile.eo_simulations_quota ?? 0;
  const eoRemaining = profile.eo_simulations_remaining ?? 0;
  const isExpired = profile.expires_at ? new Date(profile.expires_at) < new Date() : false;

  const expiryDate = profile.expires_at
    ? new Date(profile.expires_at).toLocaleDateString("fr-CA", {
        timeZone: APP_TIME_ZONE,
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—";

  return (
    <div className="space-y-8">
      {/* Support — surfaced first so students don't have to scroll past everything
          else to find help */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
            Support technique
          </h2>
          <Link
            href="/dashboard/tickets"
            className="text-xs font-medium text-[var(--blue-500)] hover:text-[var(--blue-400)] transition-colors"
          >
            Voir mes tickets →
          </Link>
        </div>
        <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-6">
          <p className="mb-4 text-sm text-[var(--slate-400)]">
            Vous avez un problème technique, une question sur votre abonnement ou besoin d&apos;aide avec le contenu pédagogique ?
            Envoyez-nous un message et nous vous répondrons dans les plus brefs délais.
          </p>
          <SupportTicketForm />
        </div>
      </section>

      {/* Plan status */}
      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
          Statut de l&apos;abonnement
        </h2>
        <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              {profile.assigned_plan_ee && (
                <p className="text-lg font-bold text-[var(--brand-white)]">
                  {getPlanMeta(profile.assigned_plan_ee).label}
                </p>
              )}
              {profile.assigned_plan_eo && (
                <p className="text-lg font-bold text-[var(--brand-white)]">
                  {getPlanMeta(profile.assigned_plan_eo).label}
                </p>
              )}
              {!profile.assigned_plan_ee && !profile.assigned_plan_eo && (
                <p className="text-lg font-bold text-[var(--brand-white)]">Aucun forfait actif</p>
              )}
              {profile.expires_at && (
                <p className="text-sm text-[var(--slate-400)] mt-0.5">
                  Expire le {expiryDate}
                </p>
              )}
              <Link
                href="/dashboard/plans"
                className="mt-2 inline-block text-sm font-semibold text-[var(--blue-500)] hover:text-[var(--blue-400)]"
              >
                {profile.expires_at ? "Renouveler ou changer de forfait →" : "Choisir un forfait →"}
              </Link>
            </div>
            <span
              className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                !profile.expires_at || isExpired
                  ? "bg-[var(--brand-red)]/20 text-[var(--brand-red)]"
                  : "bg-green-900/30 text-green-400"
              }`}
            >
              {!profile.expires_at ? "Inactif" : isExpired ? "Expiré" : "Actif"}
            </span>
          </div>

          {/* Quota bars — EE and EO tracked independently */}
          <div className="space-y-4">
            <QuotaBar label="Simulations EE utilisées" quota={eeQuota} remaining={eeRemaining} />
            <QuotaBar label="Simulations EO utilisées" quota={eoQuota} remaining={eoRemaining} />
          </div>

          {/* AI corrections */}
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--slate-800)]">
            <span
              className={`h-2 w-2 rounded-full ${profile.ai_corrections_enabled ? "bg-green-400" : "bg-[var(--slate-600)]"}`}
            />
            <span className="text-xs text-[var(--slate-400)]">
              Corrections IA : {profile.ai_corrections_enabled ? "Activées" : "Désactivées"}
            </span>
          </div>
        </div>
      </section>

      {/* Sign out */}
      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
          Compte
        </h2>
        <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4 flex items-center justify-between">
          <p className="text-sm text-[var(--slate-400)]">
            Se déconnecter de votre session.
          </p>
          <SignOutButton />
        </div>
      </section>
    </div>
  );
}
