import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BackButton } from "@/components/atoms/BackButton";
import { PlanPicker } from "@/components/organisms/student/PlanPicker";
import { getPendingOrder } from "@/lib/student/planOrders";

export const dynamic = "force-dynamic";

export default async function PlansPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/plans");

  const pendingOrder = await getPendingOrder(supabase, user.id);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 p-6">
      <div>
        <BackButton href="/dashboard" label="Tableau de bord" />
        <h1 className="mt-2 text-2xl font-bold text-[var(--brand-white)]">Choisir un forfait</h1>
        <p className="mt-1 text-sm text-[var(--slate-400)]">
          Choisissez un forfait Expression Écrite, Expression Orale, ou les deux. Après votre paiement
          (Orange Money / MTN Mobile Money via WhatsApp), notre équipe confirme votre commande et vos
          simulations sont débloquées immédiatement.
        </p>
      </div>
      <PlanPicker initialOrder={pendingOrder} />
    </div>
  );
}
