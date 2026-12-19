"use client";

import { useEffect, useState } from "react";
import { ADMIN_ONLY_PLAN_CONFIG, EO_PLAN_CONFIG, PLAN_CONFIG, type PlanMeta } from "@/lib/plans";
import type { PendingPlanOrder } from "@/lib/student/access";
import { formatFcfa, orderPlanLabels, orderWhatsAppUrl } from "@/lib/student/orderMessage";
import { capture } from "@/lib/posthog";

const EE_PLANS: [string, PlanMeta][] = Object.entries({ ...ADMIN_ONLY_PLAN_CONFIG, ...PLAN_CONFIG }).sort(
  (a, b) => a[1].price - b[1].price
);
const EO_PLANS: [string, PlanMeta][] = Object.entries(EO_PLAN_CONFIG).sort((a, b) => a[1].price - b[1].price);

interface PlanPickerProps {
  /** Pre-loaded open order (server page). When undefined, it is fetched. */
  initialOrder?: PendingPlanOrder | null;
  /** Skill to highlight first (the simulation the student clicked). */
  focusSkill?: "ee" | "eo";
}

export function PlanPicker({ initialOrder, focusSkill }: PlanPickerProps) {
  const [order, setOrder] = useState<PendingPlanOrder | null | undefined>(initialOrder);
  const [planEe, setPlanEe] = useState<string | null>(null);
  const [planEo, setPlanEo] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialOrder !== undefined) return;
    let cancelled = false;
    fetch("/api/student/plan-orders")
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((j: { data: PendingPlanOrder | null }) => {
        if (!cancelled) setOrder(j.data);
      })
      .catch(() => {
        if (!cancelled) setOrder(null);
      });
    return () => {
      cancelled = true;
    };
  }, [initialOrder]);

  const total =
    (planEe ? PLAN_PRICE(planEe) : 0) + (planEo ? PLAN_PRICE(planEo) : 0);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student/plan-orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan_ee: planEe, plan_eo: planEo }),
      });
      const json = (await res.json()) as { data?: PendingPlanOrder };
      if (!res.ok || !json.data) {
        setError("Impossible d'enregistrer votre commande. Veuillez réessayer.");
        return;
      }
      capture("plan_order_created", { planEe, planEo, amount: json.data.amount });
      setOrder(json.data);
      setChanging(false);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      const res = await fetch("/api/student/plan-orders", { method: "DELETE" });
      if (res.ok) setOrder(null);
    } finally {
      setBusy(false);
    }
  }

  if (order === undefined) {
    return <p className="py-8 text-center text-sm text-[var(--slate-400)]">Chargement des forfaits…</p>;
  }

  if (order && !changing) {
    return (
      <div className="space-y-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">Commande en attente de paiement</p>
          <p className="mt-1 text-lg font-bold text-[var(--brand-white)]">
            {order.reference} — {formatFcfa(order.amount)}
          </p>
          <p className="mt-1 text-sm text-[var(--slate-300)]">{orderPlanLabels(order).join(" + ")}</p>
        </div>
        <p className="text-sm leading-relaxed text-[var(--slate-300)]">
          Effectuez votre paiement (Orange Money / MTN Mobile Money) puis envoyez-nous la référence
          <strong> {order.reference}</strong> sur WhatsApp. Vos simulations seront débloquées dès la
          confirmation du paiement par notre équipe.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={orderWhatsAppUrl(order)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => capture("plan_order_whatsapp_clicked", { reference: order.reference })}
            className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Payer via WhatsApp
          </a>
          <button
            type="button"
            onClick={() => setChanging(true)}
            disabled={busy}
            className="flex-1 rounded-xl border border-[var(--slate-700)] bg-[var(--slate-800)] px-4 py-2.5 text-sm font-medium text-[var(--slate-200)] hover:bg-[var(--slate-700)] disabled:opacity-50"
          >
            Changer de forfait
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-[var(--slate-400)] hover:text-[var(--slate-200)] disabled:opacity-50"
          >
            Annuler la commande
          </button>
        </div>
      </div>
    );
  }

  const groups: { skill: "ee" | "eo"; title: string; plans: [string, PlanMeta][]; value: string | null; set: (v: string | null) => void; unit: (m: PlanMeta) => number }[] = [
    { skill: "ee", title: "Expression Écrite", plans: EE_PLANS, value: planEe, set: setPlanEe, unit: (m) => m.eeQuota },
    { skill: "eo", title: "Expression Orale", plans: EO_PLANS, value: planEo, set: setPlanEo, unit: (m) => m.eoQuota },
  ];
  if (focusSkill === "eo") groups.reverse();

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.skill}>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">{g.title}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {g.plans.map(([key, meta]) => {
              const selected = g.value === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => g.set(selected ? null : key)}
                  className={`rounded-xl border-2 p-4 text-left transition-colors ${
                    selected
                      ? "border-blue-500 bg-blue-500/10"
                      : "border-[var(--slate-700)] bg-[var(--slate-900)] hover:border-[var(--slate-500)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--brand-white)]">{meta.label}</span>
                    {selected && <span className="text-xs font-bold text-blue-400">✓ Choisi</span>}
                  </div>
                  <p className="mt-1 text-lg font-extrabold text-[var(--brand-white)]">{formatFcfa(meta.price)}</p>
                  <p className="text-xs text-[var(--slate-400)]">
                    {g.unit(meta)} simulations · {meta.days} jours
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
      )}

      <div className="flex flex-col items-stretch gap-3 rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[var(--slate-300)]">
          Total : <span className="text-lg font-bold text-[var(--brand-white)]">{formatFcfa(total)}</span>
        </p>
        <div className="flex gap-2">
          {changing && (
            <button
              type="button"
              onClick={() => setChanging(false)}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-[var(--slate-400)] hover:text-[var(--slate-200)]"
            >
              Retour
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={busy || (!planEe && !planEo)}
            className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/30 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Envoi…" : "Commander"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PLAN_PRICE(key: string): number {
  return (
    EE_PLANS.find(([k]) => k === key)?.[1].price ??
    EO_PLANS.find(([k]) => k === key)?.[1].price ??
    0
  );
}
