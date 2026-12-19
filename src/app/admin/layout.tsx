import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AdminPageTemplate } from "@/components/templates/AdminPageTemplate";
import type { UserRole } from "@/lib/admin/types";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (!profile || (profile.role !== "admin" && profile.role !== "super_admin")) {
    redirect("/dashboard");
  }

  // Plan orders awaiting payment confirmation (replaces the old sign-up requests).
  const { count: pendingSignupCount } = await supabase
    .from("plan_orders")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  const { count: openTicketCount } = await supabase
    .from("support_tickets")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");

  const { count: pendingTestimonialCount } = await supabase
    .from("testimonials")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  // Fails soft (count = null → 0) until the error_tickets migration is applied.
  const { count: openErrorTicketCount } = await supabase
    .from("error_tickets")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");

  // Fails soft (count = null → 0) until the student_suggestions migration is applied.
  const { count: newSuggestionCount } = await supabase
    .from("student_suggestions")
    .select("id", { count: "exact", head: true })
    .eq("status", "new");

  return (
    <AdminPageTemplate
      currentUserName={profile.full_name ?? user.email ?? "Admin"}
      currentUserRole={profile.role as UserRole}
      openTicketCount={openTicketCount ?? 0}
      pendingSignupCount={pendingSignupCount ?? 0}
      pendingTestimonialCount={pendingTestimonialCount ?? 0}
      openErrorTicketCount={openErrorTicketCount ?? 0}
      newSuggestionCount={newSuggestionCount ?? 0}
    >
      {children}
    </AdminPageTemplate>
  );
}
