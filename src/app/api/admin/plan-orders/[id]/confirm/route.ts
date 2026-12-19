import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { requireStaff } from "@/lib/admin/requireStaff";
import { sendWelcomeEmail } from "@/lib/email/sendWelcomeEmail";

/**
 * Confirms that a plan order was paid. confirm_plan_order() runs with the
 * admin's own session (it checks the role itself) and, in one transaction,
 * grants the packs, sets quota and expiry, and logs the commission rows.
 * Then the student gets the activation (welcome) email.
 */
async function POSTHandler(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  const { data: order, error } = await auth.supabase.rpc("confirm_plan_order", { p_order_id: id });
  if (error) {
    if (error.message.includes("order_not_pending")) {
      return NextResponse.json({ error: "order_not_pending" }, { status: 409 });
    }
    if (error.message.includes("order_not_found")) {
      return NextResponse.json({ error: "order_not_found" }, { status: 404 });
    }
    if (error.code === "42501") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: `confirm_failed: ${error.message}` }, { status: 500 });
  }

  const confirmed = order as { user_id: string } | null;
  if (confirmed?.user_id) {
    const { data: profile } = await auth.supabase
      .from("profiles")
      .select("id, email, full_name, assigned_plan_ee, assigned_plan_eo, ee_simulations_quota, eo_simulations_quota, expires_at")
      .eq("id", confirmed.user_id)
      .single();

    if (profile) {
      const route = request.nextUrl.pathname;
      after(() =>
        sendWelcomeEmail(
          {
            userId: profile.id,
            email: profile.email,
            fullName: profile.full_name ?? "",
            assignedPlanEe: profile.assigned_plan_ee,
            assignedPlanEo: profile.assigned_plan_eo,
            eeQuota: profile.ee_simulations_quota,
            eoQuota: profile.eo_simulations_quota,
            expiresAt: profile.expires_at,
          },
          route
        )
      );
    }
  }

  return NextResponse.json({ data: order });
}

export const POST = withErrorReporting(POSTHandler);
