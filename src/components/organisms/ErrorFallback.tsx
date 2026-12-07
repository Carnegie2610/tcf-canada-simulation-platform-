"use client";

import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "@/lib/logging/clientReporter";

interface ErrorFallbackProps {
  error: Error & { digest?: string };
  onRetry: () => void;
  homeHref?: string;
  homeLabel?: string;
}

/**
 * Friendly French error screen used by every error.tsx boundary. It files the
 * error as a ticket — except errors carrying a `digest`, which came from the
 * server and were already filed by onRequestError (src/instrumentation.ts).
 */
export function ErrorFallback({
  error,
  onRetry,
  homeHref = "/",
  homeLabel = "Retour à l'accueil",
}: ErrorFallbackProps) {
  useEffect(() => {
    if (!error.digest) reportClientError({ error, kind: "boundary" });
  }, [error]);

  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-8 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-red)]/10 text-2xl">
          ⚠️
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-[var(--slate-200)]">
          Oups, quelque chose s&apos;est mal passé
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--slate-400)]">
          L&apos;erreur a été signalée automatiquement à notre équipe. Vous pouvez réessayer ; si
          le problème persiste, contactez-nous sur WhatsApp.
        </p>
        {error.digest && (
          <p className="mt-3 text-xs text-[var(--slate-500)]">
            Référence : <span className="font-mono">{error.digest}</span>
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <Link
            href={homeHref}
            className="rounded-lg border border-[var(--slate-700)] bg-[var(--slate-800)] px-5 py-2.5 text-xs font-semibold text-[var(--slate-200)] hover:bg-[var(--slate-700)]"
          >
            {homeLabel}
          </Link>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-[var(--brand-red)] px-6 py-2.5 text-xs font-semibold text-white shadow transition-colors hover:bg-red-600"
          >
            Réessayer
          </button>
        </div>
      </div>
    </div>
  );
}
