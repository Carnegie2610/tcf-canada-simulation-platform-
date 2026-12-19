import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { sendSignupConfirmationEmail } from "@/lib/email/sendSignupConfirmationEmail";

const SignupSchema = z.object({
  full_name: z.string().trim().min(2).max(255),
  email: z.string().trim().toLowerCase().email().max(255),
  phone: z.string().trim().max(50).optional(),
  // Supabase/bcrypt ignores anything past 72 bytes.
  password: z.string().min(8).max(72),
});

/**
 * Public self-service sign-up. Creates an UNCONFIRMED auth user plus a student
 * profile with no pack (quotas 0, no expiry): the student space opens once the
 * email is confirmed, with every simulation locked until a plan order is
 * confirmed by an admin.
 *
 * generateLink() (service role) is used instead of auth.signUp() so the
 * confirmation email is sent by the app, with the app's own branding, and the
 * flow doesn't depend on the Supabase SMTP setup.
 */
async function POSTHandler(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { full_name, email, phone, password } = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ error: "already_registered" }, { status: 409 });
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "signup",
    email,
    password,
    options: { data: { full_name } },
  });

  if (linkError?.code === "email_exists" || linkError?.status === 422) {
    return NextResponse.json({ error: "already_registered" }, { status: 409 });
  }
  if (linkError || !link?.user || !link.properties?.hashed_token) {
    return NextResponse.json(
      { error: `signup_failed: ${linkError?.message ?? "no link returned"}` },
      { status: 500 }
    );
  }

  const userId = link.user.id;
  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    email,
    full_name,
    phone: phone || null,
    role: "student",
    assigned_plan_ee: null,
    assigned_plan_eo: null,
    ee_simulations_quota: 0,
    ee_simulations_remaining: 0,
    eo_simulations_quota: 0,
    eo_simulations_remaining: 0,
    ai_corrections_enabled: true,
    expires_at: null,
    confirmation_sent_at: new Date().toISOString(),
  });

  if (profileError) {
    // Never leave an auth user without a profile: it could log in but the
    // dashboard couldn't load it, and the email would stay taken.
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: `profile_create_failed: ${profileError.message}` },
      { status: 500 }
    );
  }

  const emailResult = await sendSignupConfirmationEmail(
    { userId, email, fullName: full_name, tokenHash: link.properties.hashed_token, type: "signup" },
    request.nextUrl.pathname
  );

  return NextResponse.json({ ok: true, emailSent: emailResult.sent }, { status: 201 });
}

export const POST = withErrorReporting(POSTHandler);
