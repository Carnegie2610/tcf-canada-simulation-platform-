// Whether a student can start a new simulation in one skill (EE or EO).
// Client-safe: no server imports.
//
//  none      → no pack for this skill (fresh sign-up, or only the other skill bought)
//  expired   → had a pack, past its expiry date
//  exhausted → pack still valid but every simulation is used
//  active    → can start a new simulation
export type SkillAccess = "active" | "none" | "expired" | "exhausted";

export interface SkillQuota {
  quota: number | null;
  remaining: number | null;
  expiresAt: string | null;
}

export function skillAccess({ quota, remaining, expiresAt }: SkillQuota, now: Date = new Date()): SkillAccess {
  if (!expiresAt || !quota || quota <= 0) return "none";
  if (new Date(expiresAt).getTime() <= now.getTime()) return "expired";
  if (remaining == null || remaining <= 0) return "exhausted";
  return "active";
}

/** Heading shown above the plans when a locked simulation is clicked. */
export function lockedReason(access: SkillAccess): string {
  switch (access) {
    case "expired":
      return "Votre forfait a expiré. Choisissez un nouveau forfait pour continuer à vous entraîner.";
    case "exhausted":
      return "Vous avez utilisé toutes vos simulations. Choisissez un forfait pour en obtenir de nouvelles.";
    case "none":
      return "Cette simulation est verrouillée. Choisissez un forfait pour débloquer toutes les simulations.";
    default:
      return "";
  }
}

/** A student's open order, as shown in the student space. */
export interface PendingPlanOrder {
  id: string;
  reference: string;
  plan_ee: string | null;
  plan_eo: string | null;
  amount: number;
  created_at: string;
}
