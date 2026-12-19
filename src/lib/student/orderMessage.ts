import { getPlanMeta } from "@/lib/plans";
import { buildWhatsAppUrl } from "@/lib/constants/contact";
import type { PendingPlanOrder } from "./access";

// Client-safe.

export function formatFcfa(amount: number): string {
  return `${amount.toLocaleString("fr-FR")} F CFA`;
}

export function orderPlanLabels(order: Pick<PendingPlanOrder, "plan_ee" | "plan_eo">): string[] {
  return [order.plan_ee, order.plan_eo]
    .filter((p): p is string => p != null)
    .map((p) => getPlanMeta(p).label);
}

/** wa.me link prefilled with the order reference, packs and amount. */
export function orderWhatsAppUrl(order: PendingPlanOrder): string {
  return buildWhatsAppUrl(
    `Bonjour OBJECTIF 4C2, je souhaite payer ma commande *${order.reference}* : ${orderPlanLabels(order).join(" + ")} — ${formatFcfa(order.amount)}. Merci de m'indiquer la procédure de paiement.`
  );
}
