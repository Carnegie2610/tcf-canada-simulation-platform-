import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import {
  ORDERABLE_EE_PLANS,
  ORDERABLE_EO_PLANS,
  PENDING_ORDER_COLUMNS,
  generateOrderReference,
  getPendingOrder,
  orderAmount,
} from "@/lib/student/planOrders";

const eeKeys = Object.keys(ORDERABLE_EE_PLANS) as [string, ...string[]];
const eoKeys = Object.keys(ORDERABLE_EO_PLANS) as [string, ...string[]];

const PlanOrderSchema = z
  .object({
    plan_ee: z.enum(eeKeys).nullable().default(null),
    plan_eo: z.enum(eoKeys).nullable().default(null),
  })
  .refine((v) => v.plan_ee !== null || v.plan_eo !== null, { message: "no_plan" });

type StudentAuth =
  | { ok: false; response: NextResponse }
  | { ok: true; supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>; userId: string };

async function requireStudent(): Promise<StudentAuth> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "student") {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { ok: true, supabase, userId: user.id };
}

/** The student's open order, if any. */
async function GETHandler() {
  const auth = await requireStudent();
  if (!auth.ok) return auth.response;
  const order = await getPendingOrder(auth.supabase, auth.userId);
  return NextResponse.json({ data: order });
}

/**
 * Places an order for an EE and/or EO pack. Replaces any order still pending
 * (one open order per student). Nothing is unlocked here: an admin confirms
 * the payment, which grants the pack through confirm_plan_order().
 */
async function POSTHandler(request: NextRequest) {
  const auth = await requireStudent();
  if (!auth.ok) return auth.response;

  const body: unknown = await request.json().catch(() => null);
  const parsed = PlanOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const { plan_ee, plan_eo } = parsed.data;

  // Service role: students can't write plan_orders directly (RLS). The user id
  // comes from the verified session, never from the body.
  const admin = createSupabaseAdminClient();

  await admin
    .from("plan_orders")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("user_id", auth.userId)
    .eq("status", "pending");

  // The reference is random: retry the rare collision on its UNIQUE constraint.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await admin
      .from("plan_orders")
      .insert({
        user_id: auth.userId,
        plan_ee,
        plan_eo,
        amount: orderAmount(plan_ee, plan_eo),
        reference: generateOrderReference(),
      })
      .select(PENDING_ORDER_COLUMNS)
      .single();

    if (!error && data) return NextResponse.json({ data }, { status: 201 });
    if (error?.code !== "23505") {
      return NextResponse.json({ error: `order_create_failed: ${error?.message ?? "unknown"}` }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "order_create_failed: reference collision" }, { status: 500 });
}

/** Cancels the student's open order. */
async function DELETEHandler() {
  const auth = await requireStudent();
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("plan_orders")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("user_id", auth.userId)
    .eq("status", "pending");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export const GET = withErrorReporting(GETHandler);
export const POST = withErrorReporting(POSTHandler);
export const DELETE = withErrorReporting(DELETEHandler);
