import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { sendSignupConfirmationEmail } from "@/lib/email/sendSignupConfirmationEmail";

const ResendSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
});

const COOLDOWN_MS = 60_000;

/**
 * Sends a fresh confirmation link to an account whose email isn't confirmed
 * yet. Always answers 200 for a well-formed request, so it can't be used to
 * find out which addresses have an account; at most one email per minute.
 *
 * A magic link is used (not a new signup link): verifying it also confirms the
 * email, and it doesn't need the password again.
 */
async function POSTHandler(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = ResendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { email } = parsed.data;
  const ok = NextResponse.json({ ok: true });
  const admin = createSupabaseAdminClient();

  const { data: profile } = await admin
    .from("profiles")
    .select("id, full_name, role, confirmation_sent_at")
    .eq("email", email)
    .maybeSingle();
  if (!profile || profile.role !== "student") return ok;

  const lastSent = profile.confirmation_sent_at ? Date.parse(profile.confirmation_sent_at) : 0;
  if (Date.now() - lastSent < COOLDOWN_MS) return ok;

  const { data: authUser } = await admin.auth.admin.getUserById(profile.id);
  if (!authUser?.user || authUser.user.email_confirmed_at) return ok;

  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !link?.properties?.hashed_token) return ok;

  await admin
    .from("profiles")
    .update({ confirmation_sent_at: new Date().toISOString() })
    .eq("id", profile.id);

  await sendSignupConfirmationEmail(
    {
      userId: profile.id,
      email,
      fullName: profile.full_name ?? "",
      tokenHash: link.properties.hashed_token,
      type: "magiclink",
    },
    request.nextUrl.pathname
  );

  return ok;
}

export const POST = withErrorReporting(POSTHandler);
