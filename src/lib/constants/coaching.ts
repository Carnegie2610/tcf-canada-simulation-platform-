import { buildWhatsAppUrl } from "./contact";

// One-to-one coaching offers shown in the public pricing section. Booking is
// done over WhatsApp for now (no online payment).
// TODO(coaching commission): once the developer commission rate for coaching
// is decided, coaching sales need to be recorded as payments (with
// `commission`) so they flow into the "Montant à régler" card — see
// src/lib/admin/payouts.ts and src/lib/plans.ts.

export type CoachingOfferId = "single" | "pack4";

export interface CoachingOffer {
  id: CoachingOfferId;
  title: string;
  sessions: number;
  /** Price in F CFA (integer). */
  price: number;
  detail: string;
  badge?: string;
}

export const COACHING_OFFERS: readonly CoachingOffer[] = [
  {
    id: "single",
    title: "1 séance",
    sessions: 1,
    price: 7500,
    detail: "1 heure de coaching individuel",
  },
  {
    id: "pack4",
    title: "Pack 4 séances",
    sessions: 4,
    price: 25000,
    detail: "4 × 1 heure, à planifier selon vos disponibilités",
    badge: "Économisez 5 000 FCFA",
  },
];

export const COACHING_INCLUDES: readonly string[] = [
  "Diagnostic de votre niveau actuel à l'écrit et à l'oral",
  "Plan de préparation adapté à votre objectif",
  "Pratique en direct de l'expression écrite et orale",
  "Retours détaillés et conseils concrets après chaque séance",
];

/** "7 500" — French grouping with a regular space, matching the pricing cards. */
export function formatFcfa(amount: number): string {
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function buildCoachingMessage(offer: CoachingOffer): string {
  return `Bonjour OBJECTIF 4C2, je souhaite réserver un coaching individuel : *${offer.title}* (${formatFcfa(offer.price)} FCFA). Quelles sont vos disponibilités ?`;
}

export function buildCoachingWhatsAppUrl(offer: CoachingOffer): string {
  return buildWhatsAppUrl(buildCoachingMessage(offer));
}
