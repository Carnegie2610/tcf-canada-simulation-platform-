import { NextResponse } from "next/server";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

type GuardResult =
  | { userId: string; email: string | null; error: null }
  | { userId: null; email: null; error: NextResponse };

/** Route-handler guard: the caller must be signed in with role admin or super_admin. */
export async function requireAdminApi(supabase: ServerClient): Promise<GuardResult> {
  return requireRoles(supabase, ["admin", "super_admin"]);
}

/** Route-handler guard for money pages (commissions, payouts): super_admin only. */
export async function requireSuperAdminApi(supabase: ServerClient): Promise<GuardResult> {
  return requireRoles(supabase, ["super_admin"]);
}

async function requireRoles(
  supabase: ServerClient,
  allowed: readonly string[]
): Promise<GuardResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      userId: null,
      email: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile?.role || !allowed.includes(profile.role)) {
    return {
      userId: null,
      email: null,
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { userId: user.id, email: user.email ?? null, error: null };
}
