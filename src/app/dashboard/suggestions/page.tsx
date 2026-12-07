import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BackButton } from "@/components/atoms/BackButton";
import { SuggestionsPanel } from "@/components/organisms/student/SuggestionsPanel";
import {
  checkSuggestionQuota,
  suggestionWindowStart,
  type StudentSuggestion,
} from "@/lib/suggestions";

export const dynamic = "force-dynamic";

export default async function SuggestionsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Fails soft (empty list) until the student_suggestions migration is applied.
  const [list, recent] = await Promise.all([
    supabase
      .from("student_suggestions")
      .select("id, category, message, rating, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("student_suggestions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gt("created_at", suggestionWindowStart().toISOString()),
  ]);

  const suggestions = (list.data ?? []) as StudentSuggestion[];
  const { remaining } = checkSuggestionQuota(recent.count ?? 0);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <div>
        <BackButton href="/dashboard" label="Tableau de bord" />
        <h1 className="mt-2 text-2xl font-bold text-[var(--brand-white)]">Vos suggestions</h1>
        <p className="mt-1 text-sm text-[var(--slate-400)]">
          Une idée, un sujet qui manque, une remarque sur la correction IA ? Dites-le-nous : chaque
          suggestion est lue par l&apos;équipe et vous pouvez suivre ce qu&apos;elle devient.
        </p>
      </div>

      <SuggestionsPanel initialSuggestions={suggestions} initialRemaining={remaining} />
    </div>
  );
}
