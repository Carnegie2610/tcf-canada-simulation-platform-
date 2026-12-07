"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ToggleSwitch } from "@/components/atoms/ToggleSwitch";
import { useConsent } from "@/hooks/useConsent";
import { OPEN_CONSENT_PANEL_EVENT, saveBrowserConsent } from "@/lib/consent/browser";
import { needsConsentPrompt } from "@/lib/consent/consent";

// "Tout refuser" and "Tout accepter" deliberately share one style: refusing
// must be as easy and as visible as accepting (CNIL guidance).
const choiceButton =
  "rounded-lg border border-[var(--slate-600)] bg-[var(--slate-800)] px-4 py-2.5 text-sm font-semibold text-[var(--slate-200)] transition-colors hover:bg-[var(--slate-700)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-red)]";

const linkButton =
  "rounded-lg px-4 py-2.5 text-sm font-semibold text-[var(--accent-blue-text)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-red)]";

export function CookieConsent() {
  const { ready, consent } = useConsent();
  const [panelOpen, setPanelOpen] = useState(false);
  const [analyticsChoice, setAnalyticsChoice] = useState(false);

  // Footer "Gérer les cookies" / the /cookies page reopen the panel at any time.
  useEffect(() => {
    function open() {
      setAnalyticsChoice(consent?.analytics ?? false);
      setPanelOpen(true);
    }
    window.addEventListener(OPEN_CONSENT_PANEL_EVENT, open);
    return () => window.removeEventListener(OPEN_CONSENT_PANEL_EVENT, open);
  }, [consent]);

  useEffect(() => {
    if (!panelOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPanelOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen]);

  function decide(analytics: boolean) {
    saveBrowserConsent(analytics);
    setPanelOpen(false);
  }

  if (!ready) return null;

  if (panelOpen) {
    return (
      <div
        className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 px-4 py-6 backdrop-blur-sm sm:items-center"
        onClick={() => setPanelOpen(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-panel-title"
          className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-6 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 id="cookie-panel-title" className="font-display text-xl font-bold text-[var(--slate-200)]">
            Gérer mes préférences cookies
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--slate-400)]">
            Choisissez les catégories que vous acceptez. Vous pouvez modifier ce choix à tout moment
            via « Gérer les cookies » en bas de page.{" "}
            <Link href="/cookies" className="text-[var(--accent-blue-text)] underline-offset-2 hover:underline">
              Détail des cookies
            </Link>
          </p>

          <div className="mt-5 space-y-3">
            <div className="rounded-xl border border-[var(--slate-700)] p-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-[var(--slate-200)]">Essentiels</p>
                <span className="flex items-center gap-2 text-xs text-[var(--slate-500)]">
                  Toujours actifs
                  <ToggleSwitch checked disabled label="Cookies essentiels (toujours actifs)" />
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--slate-400)]">
                Nécessaires au fonctionnement du site : votre session de connexion (Supabase), la
                mémorisation de votre thème clair/sombre et de ce choix de cookies. Ils ne servent
                pas à vous suivre.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--slate-700)] p-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-[var(--slate-200)]">Mesure d&apos;audience</p>
                <ToggleSwitch
                  checked={analyticsChoice}
                  onChange={setAnalyticsChoice}
                  label="Cookies de mesure d'audience (PostHog)"
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--slate-400)]">
                PostHog nous aide à comprendre quelles pages et fonctionnalités sont utilisées afin
                d&apos;améliorer la plateforme. Désactivé tant que vous ne l&apos;acceptez pas.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => decide(false)} className={choiceButton}>
              Tout refuser
            </button>
            <button type="button" onClick={() => decide(analyticsChoice)} className={choiceButton}>
              Enregistrer mes choix
            </button>
            <button type="button" onClick={() => decide(true)} className={choiceButton}>
              Tout accepter
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!needsConsentPrompt(consent)) return null;

  return (
    <div
      role="region"
      aria-label="Consentement aux cookies"
      className="fixed inset-x-0 bottom-0 z-[60] px-3 pb-3 sm:px-4 sm:pb-4"
    >
      <div className="mx-auto w-full max-w-4xl rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-5 shadow-2xl shadow-black/40">
        <p className="text-sm font-semibold text-[var(--slate-200)]">🍪 Vos préférences cookies</p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--slate-400)]">
          Nous utilisons des cookies essentiels au fonctionnement du site et, avec votre accord, des
          cookies de mesure d&apos;audience (PostHog) pour améliorer la plateforme.{" "}
          <Link href="/cookies" className="text-[var(--accent-blue-text)] underline-offset-2 hover:underline">
            En savoir plus
          </Link>
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={() => {
              setAnalyticsChoice(false);
              setPanelOpen(true);
            }}
            className={`${linkButton} sm:mr-auto`}
          >
            Personnaliser
          </button>
          <button type="button" onClick={() => decide(false)} className={choiceButton}>
            Tout refuser
          </button>
          <button type="button" onClick={() => decide(true)} className={choiceButton}>
            Tout accepter
          </button>
        </div>
      </div>
    </div>
  );
}
