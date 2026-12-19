"use client";

import { useEffect, useState } from "react";
import { getPlanMeta } from "@/lib/plans";
import { Loader } from "@/components/atoms/Loader";
import { APP_TIME_ZONE } from "@/lib/dates";
import { formatFcfa } from "@/lib/student/orderMessage";

type OrderStatus = "pending" | "confirmed" | "cancelled";

interface PlanOrder {
  id: string;
  reference: string;
  plan_ee: string | null;
  plan_eo: string | null;
  amount: number;
  status: OrderStatus;
  created_at: string;
  confirmed_at: string | null;
  cancelled_at: string | null;
  student: { id: string; full_name: string; email: string; phone: string | null } | null;
}

/** Sign-up requests from before self-service sign-up: read-only history. */
interface LegacyRequest {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

type Tab = OrderStatus | "all" | "legacy";

const TAB_LABEL: Record<Tab, string> = {
  pending: "En attente",
  confirmed: "Confirmées",
  cancelled: "Annulées",
  all: "Toutes",
  legacy: "Anciennes demandes",
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  confirmed: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  cancelled: "bg-red-500/15 text-red-400 border-red-500/30",
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "En attente de paiement",
  confirmed: "Payée",
  cancelled: "Annulée",
};

function whatsappHref(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: APP_TIME_ZONE });

export default function OrdersPage() {
  const [orders, setOrders] = useState<PlanOrder[] | null>(null);
  const [legacy, setLegacy] = useState<LegacyRequest[] | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function load() {
    const res = await fetch("/api/admin/plan-orders");
    const json = (await res.json()) as { data?: PlanOrder[] };
    setOrders(json.data ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (tab !== "legacy" || legacy !== null) return;
    void fetch("/api/admin/signup-requests")
      .then((r) => r.json())
      .then((j: { data?: LegacyRequest[] }) => setLegacy(j.data ?? []));
  }, [tab, legacy]);

  async function confirmOrder(o: PlanOrder) {
    if (!window.confirm(`Confirmer le paiement de ${formatFcfa(o.amount)} (${o.reference}) pour ${o.student?.full_name ?? "cet étudiant"} ? Ses simulations seront débloquées.`)) return;
    setBusyId(o.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/plan-orders/${o.id}/confirm`, { method: "POST" });
      setMessage(
        res.ok
          ? { kind: "ok", text: `Commande ${o.reference} confirmée : les simulations de ${o.student?.full_name ?? "l'étudiant"} sont débloquées.` }
          : { kind: "error", text: res.status === 409 ? "Cette commande n'est plus en attente." : "La confirmation a échoué. Réessayez." }
      );
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function cancelOrder(o: PlanOrder) {
    if (!window.confirm(`Annuler la commande ${o.reference} ?`)) return;
    setBusyId(o.id);
    try {
      await fetch(`/api/admin/plan-orders/${o.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const all = orders ?? [];
  const count = (t: Tab) =>
    t === "legacy" ? legacy?.length ?? null : t === "all" ? all.length : all.filter((o) => o.status === t).length;
  const visible = all.filter((o) => tab === "all" || o.status === tab);
  const pendingCount = count("pending") ?? 0;

  return (
    <div className="p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--brand-white)]">
            Commandes
            {pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-red-500 px-2.5 py-0.5 align-middle text-sm font-bold text-white">
                {pendingCount}
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-[var(--slate-400)]">
            Les étudiants créent leur compte et choisissent leur forfait eux-mêmes. Confirmez une
            commande dès réception du paiement pour débloquer leurs simulations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["pending", "confirmed", "cancelled", "all", "legacy"] as const).map((t) => {
            const c = count(t);
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                  tab === t
                    ? "border-blue-500 bg-blue-600/20 text-blue-300"
                    : "border-[var(--slate-700)] text-[var(--slate-400)] hover:bg-[var(--slate-800)]"
                }`}
              >
                {TAB_LABEL[t]}
                {c !== null ? ` (${c})` : ""}
              </button>
            );
          })}
        </div>
      </div>

      {message && (
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
            message.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              : "border-red-500/30 bg-red-500/10 text-red-400"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="mt-6 space-y-3">
        {tab === "legacy" ? (
          <LegacyList items={legacy} />
        ) : orders === null ? (
          <Loader variant="inline" label="Chargement des commandes…" />
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-10 text-center text-sm text-[var(--slate-500)]">
            Aucune commande dans « {TAB_LABEL[tab]} ».
          </div>
        ) : (
          visible.map((o) => (
            <div key={o.id} className="overflow-hidden rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--slate-800)] bg-[var(--slate-800)]/30 px-5 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded-md bg-[var(--slate-800)] px-2 py-1 font-mono text-xs font-bold text-[var(--slate-200)]">
                    {o.reference}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--brand-white)]">
                      {o.student?.full_name ?? "Compte supprimé"}
                    </p>
                    <p className="text-[11px] text-[var(--slate-500)]">Commandée le {fmtDate(o.created_at)}</p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[o.status]}`}>
                    {STATUS_LABEL[o.status]}
                  </span>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {o.student?.phone && (
                    <a
                      href={whatsappHref(
                        o.student.phone,
                        `Bonjour ${o.student.full_name}, nous avons bien reçu votre commande ${o.reference} (${formatFcfa(o.amount)}) sur Objectif 4C2.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-emerald-500/40 bg-emerald-600/10 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:bg-emerald-600/20"
                    >
                      💬 WhatsApp
                    </a>
                  )}
                  {o.status === "pending" && (
                    <>
                      <button
                        onClick={() => void confirmOrder(o)}
                        disabled={busyId === o.id}
                        className="rounded-lg bg-[var(--blue-600)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--blue-500)] disabled:opacity-50"
                      >
                        ✓ Confirmer le paiement
                      </button>
                      <button
                        onClick={() => void cancelOrder(o)}
                        disabled={busyId === o.id}
                        className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                      >
                        Annuler
                      </button>
                    </>
                  )}
                </div>
              </div>

              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b border-[var(--slate-800)]/60">
                    <th scope="row" className={thCls}>Forfaits</th>
                    <td className={tdCls}>
                      <span className="flex flex-wrap gap-1.5">
                        {o.plan_ee && (
                          <span className="rounded-md border border-blue-500/40 bg-blue-600/10 px-2 py-0.5 text-[11px] text-[var(--accent-blue-text)]">
                            EE · {getPlanMeta(o.plan_ee).label}
                          </span>
                        )}
                        {o.plan_eo && (
                          <span className="rounded-md border border-emerald-500/40 bg-emerald-600/10 px-2 py-0.5 text-[11px] text-emerald-400">
                            EO · {getPlanMeta(o.plan_eo).label}
                          </span>
                        )}
                      </span>
                    </td>
                  </tr>
                  <tr className="border-b border-[var(--slate-800)]/60">
                    <th scope="row" className={thCls}>Montant</th>
                    <td className={`${tdCls} font-semibold text-[var(--brand-white)]`}>{formatFcfa(o.amount)}</td>
                  </tr>
                  <tr className="border-b border-[var(--slate-800)]/60">
                    <th scope="row" className={thCls}>Contact</th>
                    <td className={tdCls}>
                      {o.student ? (
                        <>
                          <a href={`mailto:${o.student.email}`} className="text-[var(--accent-blue-text)] hover:underline">
                            {o.student.email}
                          </a>
                          {o.student.phone && <span className="ml-3 text-[var(--slate-300)]">{o.student.phone}</span>}
                        </>
                      ) : (
                        <span className="text-[var(--slate-500)]">—</span>
                      )}
                    </td>
                  </tr>
                  {(o.confirmed_at || o.cancelled_at) && (
                    <tr>
                      <th scope="row" className={thCls}>{o.confirmed_at ? "Confirmée le" : "Annulée le"}</th>
                      <td className={tdCls}>{fmtDate((o.confirmed_at ?? o.cancelled_at)!)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function LegacyList({ items }: { items: LegacyRequest[] | null }) {
  if (items === null) return <Loader variant="inline" label="Chargement des anciennes demandes…" />;
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-10 text-center text-sm text-[var(--slate-500)]">
        Aucune ancienne demande.
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-[var(--slate-400)]">
        Demandes reçues avant l&apos;inscription en libre-service. Les personnes encore en attente
        peuvent désormais créer leur compte elles-mêmes sur /inscription.
      </p>
      <div className="overflow-x-auto rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--slate-800)] text-left text-xs uppercase tracking-wider text-[var(--slate-500)]">
              <th className="px-4 py-2">Nom</th>
              <th className="px-4 py-2">E-mail</th>
              <th className="px-4 py-2">Statut</th>
              <th className="px-4 py-2">Reçue le</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} className="border-b border-[var(--slate-800)]/60 last:border-0">
                <td className="px-4 py-2 text-[var(--slate-200)]">{r.full_name}</td>
                <td className="px-4 py-2 text-[var(--slate-300)]">{r.email}</td>
                <td className="px-4 py-2 text-[var(--slate-400)]">
                  {r.status === "pending" ? "En attente" : r.status === "approved" ? "Approuvée" : "Refusée"}
                </td>
                <td className="px-4 py-2 text-[var(--slate-500)]">{fmtDate(r.created_at)}</td>
                <td className="px-4 py-2 text-right">
                  {r.status === "pending" && r.phone && (
                    <a
                      href={whatsappHref(
                        r.phone,
                        `Bonjour ${r.full_name}, l'inscription sur Objectif 4C2 se fait désormais en ligne : créez votre compte sur https://objectif4c2.com/inscription puis choisissez votre forfait.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-emerald-400 hover:underline"
                    >
                      💬 Inviter à s&apos;inscrire
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const thCls = "w-40 px-5 py-2.5 text-left align-top text-xs font-medium text-[var(--slate-500)]";
const tdCls = "px-5 py-2.5 text-[var(--slate-300)]";
