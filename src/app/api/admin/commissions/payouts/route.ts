import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { loadPayoutOverview } from "@/lib/admin/payoutQueries";
import { SettleCommissionsSchema, mapSettleError } from "@/lib/admin/payouts";

/** GET ?page=N — what is still owed to the developer + one page of payout history. */
async function GETHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireSuperAdminApi(supabase);
  if (auth.error) return auth.error;

  const pageParam = Number.parseInt(request.nextUrl.searchParams.get("page") ?? "1", 10);
  const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

  try {
    const overview = await loadPayoutOverview(createSupabaseAdminClient(), page, {
      userId: auth.userId,
      email: auth.email,
    });
    return NextResponse.json(overview);
  } catch (err) {
    const message = err instanceof Error ? err.message : "payout_overview_failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST — settle the outstanding commission. The body carries the exact payment
 * ids and amount the admin saw; settle_commissions() refuses the payout if the
 * outstanding set changed meanwhile, so nothing is ever settled by surprise.
 */
async function POSTHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireSuperAdminApi(supabase);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const parsed = SettleCommissionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données du règlement invalides.", issues: parsed.error.issues.map((i) => i.path.join(".")) },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("settle_commissions", {
    p_payment_ids: input.paymentIds,
    p_expected_amount: input.amount,
    p_payee_email: input.payeeEmail,
    p_payment_method: input.paymentMethod,
    p_transaction_reference: input.transactionReference,
    p_note: input.note ?? null,
    p_created_by: auth.userId,
  });

  if (error) {
    const mapped = mapSettleError(error.message, error.code);
    return NextResponse.json({ error: mapped.error, code: mapped.code }, { status: mapped.status });
  }

  // Return the refreshed overview so the card and history update in one round trip.
  try {
    const overview = await loadPayoutOverview(admin, 1, { userId: auth.userId, email: auth.email });
    return NextResponse.json({ payout: data as unknown, ...overview }, { status: 201 });
  } catch {
    // The payout itself succeeded; the client will refetch.
    return NextResponse.json({ payout: data as unknown }, { status: 201 });
  }
}

export const GET = withErrorReporting(GETHandler);
export const POST = withErrorReporting(POSTHandler);
