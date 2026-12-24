"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { isChunkLoadError, isConnectionError, reportClientError } from "@/lib/logging/clientReporter";

const RELOAD_KEY = "chunk_reload_at";
const RELOAD_WINDOW_MS = 60_000;

/** Allows one automatic reload per minute, so a file that is really missing can't loop. */
function claimAutoReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? "0");
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

interface ErrorFallbackProps {
  error: Error & { digest?: string };
  onRetry: () => void;
  homeHref?: string;
  homeLabel?: string;
}

/**
 * Friendly French error screen used by every error.tsx boundary. It files the
 * error as a ticket — except errors carrying a `digest`, which came from the
 * server and were already filed by onRequestError (src/instrumentation.ts), and
 * dropped connections, which are the visitor's network and not a bug.
 *
 * A script that fails to load is usually a page left open across a deploy: the
 * page reloads once by itself, and a ticket is filed only if that didn't help.
 */
export function ErrorFallback({
  error,
  onRetry,
  homeHref = "/",
  homeLabel = "Retour à l'accueil",
}: ErrorFallbackProps) {
  const connectionLost = isConnectionError(error);
  const chunkFailed = isChunkLoadError(error);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (error.digest || connectionLost) return;
    if (chunkFailed && claimAutoReload()) {
      setReloading(true);
      window.location.reload();
      return;
    }
    reportClientError({ error, kind: "boundary" });
  }, [error, connectionLost, chunkFailed]);

  // A half-received page or script can't be repaired by re-rendering.
  const retry = connectionLost || chunkFailed ? () => window.location.reload() : onRetry;

  if (reloading) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center px-4 py-12">
        <p className="text-sm text-[var(--slate-400)]">Mise à jour de la page…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-8 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-red)]/10 text-2xl">
          {connectionLost ? "📶" : "⚠️"}
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-[var(--slate-200)]">
          {connectionLost ? "Connexion interrompue" : "Oups, quelque chose s'est mal passé"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--slate-400)]">
          {connectionLost
            ? "La page n'a pas pu se charger entièrement. Vérifiez votre connexion internet, puis réessayez."
            : "L'erreur a été signalée automatiquement à notre équipe. Vous pouvez réessayer ; si le problème persiste, contactez-nous sur WhatsApp."}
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
            onClick={retry}
            className="rounded-lg bg-[var(--brand-red)] px-6 py-2.5 text-xs font-semibold text-white shadow transition-colors hover:bg-red-600"
          >
            Réessayer
          </button>
        </div>
      </div>
    </div>
  );
}
