import { CoachingBookLink } from "@/components/molecules/CoachingBookLink";
import {
  COACHING_INCLUDES,
  COACHING_OFFERS,
  buildCoachingWhatsAppUrl,
  formatFcfa,
} from "@/lib/constants/coaching";

const CheckIcon = () => (
  <svg className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
  </svg>
);

/** One-to-one mentorship offer — deliberately styled apart from the pack cards. */
export function CoachingSection() {
  return (
    <div className="space-y-8">
      <div className="space-y-3 text-center">
        <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--slate-200)]">
          COACHING INDIVIDUEL
        </h3>
        <p className="mx-auto max-w-xl text-base text-[var(--slate-400)]">
          Un formateur rien que pour vous, en tête-à-tête.
        </p>
      </div>

      <div className="mx-auto w-full max-w-5xl rounded-3xl bg-gradient-to-r from-[var(--brand-red)] via-[var(--accent-orange-text)] to-amber-500 p-px shadow-[0_0_40px_rgba(230,51,41,0.15)]">
        <div className="grid gap-8 rounded-3xl bg-[var(--slate-900)] p-6 sm:p-8 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <span className="inline-flex items-center rounded-full border border-[var(--brand-red)]/30 bg-[var(--brand-red)]/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-[var(--accent-red-text)]">
              Nouveau · 1 à 1
            </span>
            <h4 className="mt-4 font-display text-2xl font-bold text-[var(--slate-200)] sm:text-3xl">
              Coaching individuel
            </h4>
            <p className="mt-2 text-base text-[var(--slate-400)]">
              Mentorat personnalisé en tête-à-tête avec un formateur.
            </p>
            <ul className="mt-6 space-y-3">
              {COACHING_INCLUDES.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-[var(--slate-300)]">
                  <CheckIcon />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-[var(--slate-500)]">
              Réservation et choix du créneau directement avec notre équipe sur WhatsApp.
            </p>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-2">
            {COACHING_OFFERS.map((offer) => {
              const featured = Boolean(offer.badge);
              return (
                <div
                  key={offer.id}
                  className={`relative rounded-2xl border p-5 ${
                    featured
                      ? "border-emerald-500/50 bg-emerald-500/5"
                      : "border-[var(--slate-700)] bg-[var(--slate-800)]/40"
                  }`}
                >
                  {offer.badge && (
                    <span className="absolute -top-3 right-4 whitespace-nowrap rounded-full bg-emerald-900/90 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40">
                      {offer.badge}
                    </span>
                  )}
                  <p className="text-sm font-semibold text-[var(--slate-200)]">{offer.title}</p>
                  <p className="mt-1 whitespace-nowrap text-3xl font-black text-[var(--slate-200)]">
                    {formatFcfa(offer.price)}{" "}
                    <span className="text-sm font-normal text-[var(--slate-400)]">FCFA</span>
                  </p>
                  <p className="mt-1 text-xs text-[var(--slate-400)]">{offer.detail}</p>
                  <CoachingBookLink
                    href={buildCoachingWhatsAppUrl(offer)}
                    offerId={offer.id}
                    className={`mt-4 flex w-full justify-center rounded-xl px-4 py-3 text-sm font-semibold text-white transition-all duration-200 active:scale-95 ${
                      featured
                        ? "bg-emerald-600 hover:bg-emerald-500"
                        : "bg-[var(--brand-red)] hover:bg-red-600"
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
