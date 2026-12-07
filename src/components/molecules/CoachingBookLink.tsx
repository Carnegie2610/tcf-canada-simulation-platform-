"use client";

import { capture } from "@/lib/posthog";
import type { CoachingOfferId } from "@/lib/constants/coaching";

interface CoachingBookLinkProps {
  href: string;
  offerId: CoachingOfferId;
  label?: string;
  className?: string;
}

/** Plain link to WhatsApp (works without JS); also records the click when analytics is allowed. */
export function CoachingBookLink({ href, offerId, label = "Réserver", className = "" }: CoachingBookLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => capture("coaching_cta_clicked", { offer: offerId })}
      className={className}
    >
      {label}
    </a>
  );
}
