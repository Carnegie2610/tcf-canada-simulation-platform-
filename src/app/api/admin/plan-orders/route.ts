import { NextResponse } from "next/server";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { requireStaff } from "@/lib/admin/requireStaff";

// plan_orders has two FKs to profiles (student, confirming admin): name the
// student one explicitly for the embed.
const COLUMNS =
  "id, reference, plan_ee, plan_eo, amount, status, created_at, confirmed_at, cancelled_at, student:profiles!plan_orders_user_id_fkey(id, full_name, email, phone)";

async function GETHandler() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("plan_orders")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export const GET = withErrorReporting(GETHandler);
