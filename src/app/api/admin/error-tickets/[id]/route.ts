import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/admin/requireAdminApi";
import { withErrorReporting } from "@/lib/logging/withErrorReporting";
import { ErrorTicketUpdateSchema, buildStatusUpdate } from "@/lib/logging/errorTickets";

// error_tickets reaches profiles two ways — resolved_by, and many-to-many through
// error_ticket_users — so the embed must name the FK or PostgREST rejects it
// (PGRST201 "more than one relationship was found").
const DETAIL_COLUMNS =
  "id, fingerprint, source, route, message, stack, status, occurrence_count, affected_user_count, reopened_count, first_seen_at, last_seen_at, admin_note, resolved_at, resolver:profiles!error_tickets_resolved_by_fkey(full_name)";

async function GETHandler(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid ticket ID" }, { status: 400 });
  }

  const [ticket, occurrences] = await Promise.all([
    supabase.from("error_tickets").select(DETAIL_COLUMNS).eq("id", id).maybeSingle(),
    supabase
      .from("error_occurrences")
      .select("id, created_at, context, user_id, profile:profiles(full_name, email)")
      .eq("ticket_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (ticket.error) return NextResponse.json({ error: ticket.error.message }, { status: 500 });
  if (!ticket.data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (occurrences.error) {
    return NextResponse.json({ error: occurrences.error.message }, { status: 500 });
  }

  return NextResponse.json({ data: { ...ticket.data, occurrences: occurrences.data ?? [] } });
}

async function PATCHHandler(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const auth = await requireAdminApi(supabase);
  if (auth.error) return auth.error;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid ticket ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = ErrorTicketUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const update: Record<string, string | null> = { updated_at: new Date().toISOString() };
  if (parsed.data.status) Object.assign(update, buildStatusUpdate(parsed.data.status, auth.userId));
  if (parsed.data.admin_note !== undefined) {
    update.admin_note = parsed.data.admin_note?.trim() ? parsed.data.admin_note.trim() : null;
  }

  const { data, error } = await supabase
    .from("error_tickets")
    .update(update)
    .eq("id", id)
    .select("id, status, admin_note, resolved_at")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ data });
}

export const GET = withErrorReporting(GETHandler);
export const PATCH = withErrorReporting(PATCHHandler);
