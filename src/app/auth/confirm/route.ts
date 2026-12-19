import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";

// Landing point of the sign-up confirmation email. Verifying the token marks
// the email as confirmed and opens the session (cookies set by the server
// client), so the student goes straight into their space.
const ConfirmQuerySchema = z.object({
  token_hash: z.string().min(10).max(512),
  type: z.enum(["signup", "magiclink", "email"]),
});

async function GETHandler(request: NextRequest) {
  const parsed = ConfirmQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  const failUrl = new URL("/login?error=lien_expire", request.url);
  if (!parsed.success) return NextResponse.redirect(failUrl);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: parsed.data.type,
    token_hash: parsed.data.token_hash,
  });
  if (error) return NextResponse.redirect(failUrl);

  return NextResponse.redirect(new URL("/dashboard?bienvenue=1", request.url));
}

export const GET = withErrorReporting(GETHandler);
