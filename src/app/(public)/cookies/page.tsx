import type { Metadata } from "next";
import Link from "next/link";
import { SectionLabel } from "@/components/atoms/SectionLabel";
import { ManageCookiesButton } from "@/components/atoms/ManageCookiesButton";

export const metadata: Metadata = {
  title: "Politique de cookies — Objectif 4C2 pour tous",
  description:
    "Liste des cookies et traceurs utilisés par Objectif 4C2 pour tous, leur finalité, leur durée et comment gérer votre consentement.",
  alternates: {
    canonical: "/cookies",
  },
};

interface CookieRow {
  name: string;
  purpose: string;
  duration: string;
  provider: string;
}

// Keep in sync with the code: every row is something the app really sets.
// Adding a new tracker means bumping CONSENT_VERSION (src/lib/consent/consent.ts).
const essentialCookies: CookieRow[] = [
  {
    name: "sb-…-auth-token (parfois découpé en .0, .1)",
    purpose: "Maintient votre connexion à votre espace étudiant ou administrateur.",
    duration:
      "Fin de la session de navigation ; prolongée (renouvelée à chaque visite, 400 jours maximum) si vous cochez « Se souvenir de moi ».",
    provider: "Objectif 4C2 (via Supabase)",
  },
  {
    name: "o4c2_consent",
    purpose: "Mémorise votre choix concernant les cookies de mesure d'audience.",
    duration: "6 mois",
    provider: "Objectif 4C2",
  },
];

const essentialStorage: CookieRow[] = [
  {
    name: "theme (stockage local)",
    purpose: "Mémorise votre choix de thème clair ou sombre.",
    duration: "Jusqu'à ce que vous l'effaciez",
    provider: "Objectif 4C2",
  },
  {
    name: "Brouillons de simulation (stockage de session)",
    purpose: "Copie de secours de vos réponses en cours, pour ne rien perdre en cas de coupure.",
    duration: "Fermeture de l'onglet",
    provider: "Objectif 4C2",
  },
  {
    name: "objectif4c2:whats-new-shown (stockage de session)",
    purpose: "N'affiche la fenêtre « Nouveautés » qu'une fois par session.",
    duration: "Fermeture de l'onglet",
    provider: "Objectif 4C2",
  },
  {
    name: "o4c2_chatbot_v1 (stockage de session)",
    purpose:
      "Conserve la conversation en cours avec l'assistant (chatbot) pendant votre visite. Aucun cookie n'est utilisé.",
    duration: "Fermeture de l'onglet",
    provider: "Objectif 4C2",
  },
  {
    name: "admin_dashboard_filter (stockage local, administrateurs)",
    purpose: "Mémorise le filtre de période du tableau de bord administrateur.",
    duration: "Jusqu'à ce que vous l'effaciez",
    provider: "Objectif 4C2",
  },
];

const analyticsCookies: CookieRow[] = [
  {
    name: "ph_…_posthog (cookie et stockage local)",
    purpose:
      "Identifiant aléatoire de visiteur et de session pour mesurer les pages et fonctionnalités utilisées (et, si activé, l'enregistrement de sessions de navigation).",
    duration: "1 an",
    provider: "PostHog",
  },
  {
    name: "__ph_opt_in_out_… (stockage local)",
    purpose: "Mémorise auprès de PostHog que vous avez refusé ou accepté la mesure d'audience.",
    duration: "Jusqu'à ce que vous l'effaciez",
    provider: "PostHog",
  },
];

function CookieTable({ rows }: { rows: CookieRow[] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--slate-800)]">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-[var(--slate-900)] text-[var(--slate-300)]">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">Nom</th>
            <th scope="col" className="px-3 py-2 font-semibold">Finalité</th>
            <th scope="col" className="px-3 py-2 font-semibold">Durée</th>
            <th scope="col" className="px-3 py-2 font-semibold">Émetteur</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--slate-800)] text-[var(--slate-400)]">
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="px-3 py-2 align-top font-mono text-[11px] text-[var(--slate-200)]">{row.name}</td>
              <td className="px-3 py-2 align-top">{row.purpose}</td>
              <td className="px-3 py-2 align-top">{row.duration}</td>
              <td className="px-3 py-2 align-top">{row.provider}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const h2 = "font-display text-xl font-bold text-[var(--slate-200)]";
const para = "mt-3 text-sm leading-relaxed text-[var(--slate-400)]";

export default function CookiesPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-20">
      <SectionLabel>Légal</SectionLabel>

      <h1 className="mt-6 font-display text-4xl font-black tracking-tight text-[var(--slate-200)] sm:text-5xl">
        Politique de cookies
      </h1>

      <p className="mt-6 text-base leading-relaxed text-[var(--slate-400)] sm:text-lg">
        Dernière mise à jour : 7 décembre 2026. Cette page liste les cookies et autres traceurs
        utilisés sur Objectif 4C2 pour tous, à quoi ils servent et combien de temps ils sont
        conservés. Pour le reste du traitement de vos données, consultez notre{" "}
        <Link href="/confidentialite" className="font-medium text-[var(--accent-blue-text)] underline-offset-2 hover:underline">
          Politique de confidentialité
        </Link>
        .
      </p>

      <div className="mt-8 rounded-2xl border border-[var(--slate-800)] bg-[var(--slate-900)] p-5">
        <p className="text-sm text-[var(--slate-300)]">
          Vous pouvez accepter, refuser ou modifier votre choix à tout moment. Refuser n&apos;a
          aucune conséquence sur l&apos;accès à la plateforme.
        </p>
        <ManageCookiesButton
          label="Gérer mes préférences cookies"
          className="mt-4 rounded-lg bg-[var(--brand-red)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-600"
        />
      </div>

      <div className="mt-12 space-y-12">
        <section>
          <h2 className={h2}>1. Cookies essentiels (toujours actifs)</h2>
          <p className={para}>
            Indispensables au fonctionnement du site (connexion, sécurité, mémorisation de vos
            choix). Ils ne nécessitent pas votre consentement et ne servent pas à vous suivre.
          </p>
          <CookieTable rows={essentialCookies} />
          <p className={para}>
            Nous utilisons aussi le stockage de votre navigateur (pas des cookies, et jamais
            transmis à des tiers) pour les éléments suivants :
          </p>
          <CookieTable rows={essentialStorage} />
        </section>

        <section>
          <h2 className={h2}>2. Mesure d&apos;audience (avec votre accord)</h2>
          <p className={para}>
            PostHog nous aide à comprendre comment la plateforme est utilisée afin de
            l&apos;améliorer. Il n&apos;est chargé que si vous l&apos;acceptez : sans accord, aucun
            de ces traceurs n&apos;est déposé. Si vous retirez votre accord, PostHog est arrêté et
            ses cookies sont supprimés.
          </p>
          <CookieTable rows={analyticsCookies} />
        </section>

        <section>
          <h2 className={h2}>3. Mesures sans cookie</h2>
          <p className={para}>
            Vercel Web Analytics et Vercel Speed Insights, fournis par notre hébergeur, mesurent la
            fréquentation et la performance des pages de façon agrégée, sans cookie ni identifiant
            persistant. Ils ne nécessitent donc pas de consentement.
          </p>
        </section>

        <section>
          <h2 className={h2}>4. Contact</h2>
          <p className={para}>
            Pour toute question sur les cookies ou vos données, écrivez-nous à{" "}
            <a
              href="mailto:support@objectif4c2.com"
              className="font-medium text-[var(--accent-blue-text)] underline-offset-2 hover:underline"
            >
              support@objectif4c2.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
