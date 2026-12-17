import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { listUsers, createUser } from "@/lib/admin/queries";
import { EmailAlreadyRegisteredError } from "@/lib/admin/errors";
import { UserSearchParamsSchema, CreateUserSchema } from "@/lib/schemas-admin";
import { NextRequest, NextResponse, after } from "next/server";
import { sendWelcomeEmail } from "@/lib/email/sendWelcomeEmail";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { PAYMENT_NOT_RECORDED_WARNING, reportUnrecordedPayment } from "@/lib/admin/paymentRecording";

async function requireAdmin(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, id")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin" && profile?.role !== "super_admin") {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { user, role: profile.role as string };
}

async function GETHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdmin(supabase);
  if (auth.error) return auth.error;

  const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = UserSearchParamsSchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const result = await listUsers(supabase, parsed.data);
  return NextResponse.json({ data: result });
}

async function POSTHandler(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdmin(supabase);
  if (auth.error) return auth.error;

  const body: unknown = await request.json();
  const parsed = CreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const adminSupabase = createSupabaseAdminClient();
    const { profile, paymentFailure } = await createUser(adminSupabase, {
      ...parsed.data,
      assigned_plan_ee: parsed.data.assigned_plan_ee ?? null,
      assigned_plan_eo: parsed.data.assigned_plan_eo ?? null,
      ee_simulations_quota: parsed.data.ee_simulations_quota ?? null,
      eo_simulations_quota: parsed.data.eo_simulations_quota ?? null,
      expires_at: parsed.data.expires_at ?? null,
    });

    // The account exists either way; a missing payment row only loses the
    // commission, so it is filed as a ticket and shown to the admin.
    if (paymentFailure) {
      await reportUnrecordedPayment(request.nextUrl.pathname, profile.id, paymentFailure, "create_user");
    }

    // Welcome email for students — scheduled after the response so the admin
    // isn't kept waiting, and so an email failure can never fail the account
    // creation (sendWelcomeEmail never throws and files its own error ticket).
    // This route also backs signup-request approval, which opens this same form.
    if (parsed.data.role === "student") {
      const route = request.nextUrl.pathname;
      after(() =>
        sendWelcomeEmail(
          {
            userId: profile.id,
            email: profile.email,
            fullName: profile.full_name ?? parsed.data.full_name,
            assignedPlanEe: parsed.data.assigned_plan_ee ?? null,
            assignedPlanEo: parsed.data.assigned_plan_eo ?? null,
            eeQuota: parsed.data.ee_simulations_quota ?? null,
            eoQuota: parsed.data.eo_simulations_quota ?? null,
            expiresAt: parsed.data.expires_at ?? null,
          },
          route
        )
      );
    }

    return NextResponse.json(
      paymentFailure ? { data: profile, warning: PAYMENT_NOT_RECORDED_WARNING } : { data: profile },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof EmailAlreadyRegisteredError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const GET = withErrorReporting(GETHandler);
export const POST = withErrorReporting(POSTHandler);
