"use client";

import { ErrorFallback } from "@/components/organisms/ErrorFallback";

export default function AdminError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return <ErrorFallback error={error} onRetry={unstable_retry} homeHref="/admin" homeLabel="Retour à la console" />;
}
