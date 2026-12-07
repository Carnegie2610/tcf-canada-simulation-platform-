import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";

const UpdateTestimonialSchema = z.object({
  name: z.string().min(2).max(255).optional(),
  role_text: z.string().max(255).nullable().optional(),
  rating: z.number().int().min(1).max(5).optional(),
  content: z.string().min(5).max(2000).optional(),
  avatar_path: z.string().max(512).nullable().optional(),
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  display_order: z.number().int().optional(),
});

async function requireAdmin(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin" && profile?.role !== "super_admin") {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

async function PATCHHandler(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdmin(supabase);
  if (auth.error) return auth.error;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid testimonial ID" }, { status: 400 });
  }

  const body: unknown = await request.json();
  const parsed = UpdateTestimonialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // reviewed_by/reviewed_at are always derived server-side from the acting
  // admin — never taken from the request body — whenever a moderation
  // decision (status change) is being made.
  const update: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status) {
    update.reviewed_by = auth.user.id;
    update.reviewed_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("testimonials")
    .update(update)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

async function DELETEHandler(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdmin(supabase);
  if (auth.error) return auth.error;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid testimonial ID" }, { status: 400 });
  }

  const { error } = await supabase.from("testimonials").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return new NextResponse(null, { status: 204 });
}

export const PATCH = withErrorReporting(PATCHHandler);
export const DELETE = withErrorReporting(DELETEHandler);
