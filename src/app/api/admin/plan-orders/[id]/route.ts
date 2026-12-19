import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { requireStaff } from "@/lib/admin/requireStaff";

const CancelSchema = z.object({ status: z.literal("cancelled") });

/** Cancels a pending order (e.g. payment never received). */
async function PATCHHandler(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  const parsed = CancelSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const { data, error } = await auth.supabase
    .from("plan_orders")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id, status")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "order_not_pending" }, { status: 409 });
  return NextResponse.json({ data });
}

export const PATCH = withErrorReporting(PATCHHandler);
