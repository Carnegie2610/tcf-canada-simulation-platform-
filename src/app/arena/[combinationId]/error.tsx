"use client";

import { ErrorFallback } from "@/components/organisms/ErrorFallback";

export default function ArenaError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return <ErrorFallback error={error} onRetry={unstable_retry} homeHref="/dashboard" homeLabel="Retour au tableau de bord" />;
}
