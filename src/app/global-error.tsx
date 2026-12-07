"use client";

import "./globals.css";
import { ErrorFallback } from "@/components/organisms/ErrorFallback";

// Replaces the root layout when it crashes, so it must render <html>/<body>
// and import the global styles itself.
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="fr">
      <body className="flex min-h-screen flex-col bg-[var(--slate-950)] font-sans text-[var(--slate-200)]">
        <title>Erreur — Objectif 4C2</title>
        <ErrorFallback error={error} onRetry={unstable_retry} />
      </body>
    </html>
  );
}
