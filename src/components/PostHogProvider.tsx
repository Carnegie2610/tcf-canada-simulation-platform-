"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { disablePostHog, initPostHog } from "@/lib/posthog";
import { useConsent } from "@/hooks/useConsent";
import { shouldRunAnalytics } from "@/lib/consent/consent";

/**
 * App Router client-side navigations don't fire a real page load, so
 * posthog-js's own pageview autocapture never sees them — this fires a
 * manual $pageview on every path/query change instead. Wrapped in its own
 * component (not the outer one) because useSearchParams requires a
 * Suspense boundary.
 */
function PostHogPageview({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    void initPostHog().then((client) => {
      if (!client || cancelled) return;
      const search = searchParams.toString();
      client.capture("$pageview", {
        $current_url: search ? `${pathname}?${search}` : pathname,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, pathname, searchParams]);

  return null;
}

/**
 * Starts PostHog only once the visitor has accepted audience measurement in
 * the cookie banner, and shuts it down (and wipes its cookies) as soon as
 * they refuse or withdraw.
 */
export function PostHogAnalytics() {
  const { ready, consent } = useConsent();
  const enabled = ready && shouldRunAnalytics(consent);

  useEffect(() => {
    if (!ready) return;
    if (enabled) void initPostHog();
    else disablePostHog();
  }, [ready, enabled]);

  return (
    <Suspense fallback={null}>
      <PostHogPageview enabled={enabled} />
    </Suspense>
  );
}
