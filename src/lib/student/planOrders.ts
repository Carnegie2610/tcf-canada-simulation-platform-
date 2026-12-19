import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ADMIN_ONLY_PLAN_CONFIG, EO_PLAN_CONFIG, PLAN_CONFIG, getPlanMeta } from "@/lib/plans";
import type { PendingPlanOrder } from "./access";

// SERVER ONLY.

/** Packs a student can order themselves — same catalogue as the admin form. */
export const ORDERABLE_EE_PLANS = { ...ADMIN_ONLY_PLAN_CONFIG, ...PLAN_CONFIG };
export const ORDERABLE_EO_PLANS = { ...EO_PLAN_CONFIG };

// No 0/O/1/I: the reference is read out over WhatsApp.
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateOrderReference(): string {
  let code = "";
  for (let i = 0; i < 4; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `4C2-${code}`;
}

/** Order total in FCFA, always computed here from the catalogue — never from the client. */
export function orderAmount(planEe: string | null, planEo: string | null): number {
  return [planEe, planEo]
    .filter((p): p is string => p != null)
    .reduce((sum, p) => sum + getPlanMeta(p).price, 0);
}

export const PENDING_ORDER_COLUMNS = "id, reference, plan_ee, plan_eo, amount, created_at";

export async function getPendingOrder(
  supabase: SupabaseClient,
  userId: string
): Promise<PendingPlanOrder | null> {
  const { data } = await supabase
    .from("plan_orders")
    .select(PENDING_ORDER_COLUMNS)
    .eq("user_id", userId)
    .eq("status", "pending")
    .maybeSingle();
  return (data as PendingPlanOrder | null) ?? null;
}
