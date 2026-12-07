"use client";

import { useMemo, useSyncExternalStore } from "react";
import { readBrowserConsentRaw, subscribeToConsent } from "@/lib/consent/browser";
import { parseConsent, type ConsentState } from "@/lib/consent/consent";

const SERVER_SNAPSHOT = "__server__";

function getSnapshot(): string {
  return readBrowserConsentRaw() ?? "";
}

function getServerSnapshot(): string {
  return SERVER_SNAPSHOT;
}

/**
 * Live view of the consent cookie. `ready` is false during SSR/hydration (the
 * server can't know the choice), so callers render nothing until then
 * instead of flashing the banner at people who already answered.
 */
export function useConsent(): { ready: boolean; consent: ConsentState | null } {
  const raw = useSyncExternalStore(subscribeToConsent, getSnapshot, getServerSnapshot);
  return useMemo(
    () =>
      raw === SERVER_SNAPSHOT
        ? { ready: false, consent: null }
        : { ready: true, consent: parseConsent(raw) },
    [raw]
  );
}
