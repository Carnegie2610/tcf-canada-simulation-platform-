import { PricingCard } from "@/components/molecules/PricingCard";
import { CoachingSection } from "@/components/organisms/CoachingSection";
import {
  EE_TIERS as eeTiers,
  FORMATION_SECTION_SUBTITLE,
  FORMATION_TIERS as coachingTiers,
  MIX_SECTION_SUBTITLE,
  MIX_TIERS as mixTiers,
} from "@/lib/constants/pricingTiers";

export function PricingSection() {
  return (
    <section id="tarifs" className="w-full px-4 py-20">
      <div className="mx-auto max-w-7xl space-y-16">
        <div className="text-center space-y-3">
          <h2 className="font-display bg-gradient-to-r from-[var(--brand-red)] to-[var(--accent-orange-text)] bg-clip-text text-3xl font-bold tracking-tight text-transparent">
            Choisissez votre formule
          </h2>
          <p className="mx-auto max-w-xl text-base text-[var(--slate-400)]">
            Un accès complet aux simulations TEF/TCF Canada avec corrections personnalisées
            par intelligence artificielle.
          </p>
        </div>

        {/* 1. PACK REVISION */}
        <div className="space-y-8">
          <div className="text-center space-y-3">
            <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--slate-200)]">
              PACK REVISION
            </h3>
            <p className="mx-auto max-w-xl text-base text-[var(--slate-400)]">
              {MIX_SECTION_SUBTITLE}
            </p>
          </div>
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {mixTiers.map((tier) => (
              <PricingCard key={tier.name} {...tier} signupHref="/inscription" />
            ))}
          </div>
        </div>

        {/* 2. NOS FORFAITS POUR FORMATION CHEZ NOUS */}
        <div className="space-y-8">
          <div className="text-center space-y-3">
            <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--slate-200)]">
              NOS FORFAITS POUR FORMATION CHEZ NOUS
            </h3>
            <p className="mx-auto max-w-xl text-base text-[var(--slate-400)]">
              {FORMATION_SECTION_SUBTITLE}
            </p>
          </div>
          <div className="mx-auto grid max-w-5xl grid-cols-1 items-stretch gap-6 sm:grid-cols-3">
            {coachingTiers.map((tier) => (
              <PricingCard key={tier.name} {...tier} />
            ))}
          </div>
        </div>

        {/* 3. COACHING INDIVIDUEL (1 à 1) */}
        <CoachingSection />

        {/* 4. Pack — Expression Écrite */}
        <div className="space-y-8">
          <div className="text-center space-y-3">
            <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--slate-200)]">
              Pack — Expression Écrite
            </h3>
          </div>
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {eeTiers.map((tier) => (
              <PricingCard key={tier.name} {...tier} signupHref="/inscription" />
            ))}
          </div>
        </div>

        <div className="secure-canvas-wrapper text-center">
          <p className="text-xs text-[var(--slate-500)]">
            Les contenus pédagogiques et corrigés sont protégés. Toute reproduction est interdite.
          </p>
        </div>
      </div>
    </section>
  );
}
