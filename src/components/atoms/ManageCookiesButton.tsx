"use client";

import { openConsentPanel } from "@/lib/consent/browser";

interface ManageCookiesButtonProps {
  className?: string;
  label?: string;
}

/** Reopens the cookie preferences panel (rendered by CookieConsent in the root layout). */
export function ManageCookiesButton({
  className = "",
  label = "Gérer les cookies",
}: ManageCookiesButtonProps) {
  return (
    <button type="button" onClick={openConsentPanel} className={className}>
      {label}
    </button>
  );
}
