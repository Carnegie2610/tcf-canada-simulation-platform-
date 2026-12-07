import { reportError } from "@/lib/logging/reportError";
import type { AssignedPlan } from "@/lib/admin/types";

// SERVER ONLY — files error tickets with the service-role key.

/** A sale that could not be written to `payments`: its commission is missing. */
export interface PaymentRecordFailure {
  plans: AssignedPlan[];
  message: string;
  code: string | null;
}

/** Shown in the user form when the account was saved but its sale was not. */
export const PAYMENT_NOT_RECORDED_WARNING =
  "Le compte a bien été enregistré, mais pas le paiement : sa commission n'apparaîtra pas dans « Montant à régler ». Un ticket d'erreur a été créé pour le corriger.";

/**
 * Files the failure as an error ticket. The message is fixed so repeated
 * failures group into one ticket per route; the details go in the context.
 */
export async function reportUnrecordedPayment(
  route: string,
  studentId: string,
  failure: PaymentRecordFailure,
  stage: "create_user" | "plan_change"
): Promise<void> {
  await reportError({
    source: "api",
    route,
    message: "Payment not recorded: the commission for this sale is missing",
    userId: studentId,
    context: {
      stage,
      plans: failure.plans,
      dbError: failure.message,
      dbCode: failure.code,
    },
  });
}
