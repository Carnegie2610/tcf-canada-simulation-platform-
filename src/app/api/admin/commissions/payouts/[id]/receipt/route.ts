import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { loadPayoutOverview } from "@/lib/admin/payoutQueries";
import { PayoutReceiptSchema, mapReceiptError } from "@/lib/admin/payouts";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST { status: "received" | "not_received", comment? } — the payee answers a
 * payout recorded by the other super admin. respond_to_payout() checks that the
 * caller's sign-in email is the payee email and that they didn't record it.
 */
async function POSTHandler(request: NextRequest, context: RouteContext) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireSuperAdminApi(supabase);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Règlement introuvable." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const parsed = PayoutReceiptSchema.safeParse(body);
  if (!parsed.success) {
    const missingComment =
      typeof body === "object" && body !== null && "status" in body && body.status === "not_received";
    return NextResponse.json(
      {
        error: missingComment
          ? "Expliquez ce qui ne va pas (montant, référence…)."
          : "Réponse invalide.",
      },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("respond_to_payout", {
    p_payout_id: id,
    p_user_id: auth.userId,
    p_status: parsed.data.status,
    p_comment: parsed.data.comment ?? null,
  });

  if (error) {
    const mapped = mapReceiptError(error.message);
    return NextResponse.json({ error: mapped.error, code: mapped.code }, { status: mapped.status });
  }

  const page = Number.parseInt(request.nextUrl.searchParams.get("page") ?? "1", 10);
  try {
    const overview = await loadPayoutOverview(admin, Number.isInteger(page) && page > 0 ? page : 1, {
      userId: auth.userId,
      email: auth.email,
    });
    return NextResponse.json(overview);
  } catch {
    // The answer itself was saved; the client will refetch.
    return NextResponse.json({ ok: true });
  }
}

export const POST = withErrorReporting(POSTHandler);
