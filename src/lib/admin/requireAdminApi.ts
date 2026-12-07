import { NextResponse } from "next/server";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Route-handler guard: the caller must be signed in with role admin or super_admin. */
export async function requireAdminApi(
  supabase: ServerClient
): Promise<{ userId: string; error: null } | { userId: null; error: NextResponse }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { userId: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin" && profile?.role !== "super_admin") {
    return { userId: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { userId: user.id, error: null };
}
