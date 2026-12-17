"use client";

import { useEffect, useState } from "react";
import { Loader, Spinner } from "@/components/atoms/Loader";
import { TicketStatusBadge } from "@/components/atoms/TicketStatusBadge";
import {
  ERROR_SOURCE_LABEL,
  TICKET_STATUSES,
  TICKET_STATUS_LABEL,
  type ErrorTicketDetail,
  type TicketStatus,
} from "@/lib/logging/errorTickets";
import { APP_TIME_ZONE } from "@/lib/dates";

interface ErrorTicketDrawerProps {
  ticketId: string | null;
  onClose: () => void;
  /** Called after a successful status/note change so the list can refresh. */
  onChanged: () => void;
}

const STATUS_BUTTON_STYLE: Record<TicketStatus, string> = {
  open: "border-red-500/40 text-[var(--accent-red-text)] hover:bg-red-500/10",
  in_progress: "border-amber-500/40 text-[var(--accent-amber-text)] hover:bg-amber-500/10",
  resolved: "border-emerald-500/40 text-[var(--accent-emerald-text)] hover:bg-emerald-500/10",
  ignored: "border-[var(--slate-600)] text-[var(--slate-400)] hover:bg-[var(--slate-800)]",
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { timeZone: APP_TIME_ZONE, dateStyle: "short", timeStyle: "medium" });
}

export function ErrorTicketDrawer({ ticketId, onClose, onChanged }: ErrorTicketDrawerProps) {
  const [ticket, setTicket] = useState<ErrorTicketDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState<TicketStatus | "note" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!ticketId) return;
    let cancelled = false;
    setTicket(null);
    setLoadError(null);
    fetch(`/api/admin/error-tickets/${ticketId}`)
      .then((res) => res.json())
      .then((json: { data?: ErrorTicketDetail; error?: string }) => {
        if (cancelled) return;
        if (!json.data) {
          setLoadError(json.error ?? "Ticket introuvable.");
          return;
        }
        setTicket(json.data);
        setNote(json.data.admin_note ?? "");
      })
      .catch(() => !cancelled && setLoadError("Erreur réseau."));
    return () => {
      cancelled = true;
    };
  }, [ticketId, reloadKey]);

  useEffect(() => {
    if (!ticketId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ticketId, onClose]);

  if (!ticketId) return null;

  async function patch(body: { status?: TicketStatus; admin_note?: string | null }, key: TicketStatus | "note") {
    if (!ticketId) return;
    setSaving(key);
    setSaveError(null);
    try {
      const res = await fetch(`/api/admin/error-tickets/${ticketId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(json.error ?? "La mise à jour a échoué.");
        return;
      }
      setReloadKey((k) => k + 1);
      onChanged();
    } catch {
      setSaveError("Erreur réseau.");
    } finally {
      setSaving(null);
    }
  }

  const noteChanged = ticket !== null && note.trim() !== (ticket.admin_note ?? "").trim();

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Détail du ticket d'erreur"
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-[var(--slate-700)] bg-[var(--slate-950)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--slate-800)] px-6 py-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
            Ticket d&apos;erreur
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-md px-2 py-1 text-lg text-[var(--slate-400)] hover:bg-[var(--slate-800)] hover:text-[var(--slate-200)]"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loadError ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
              {loadError}
            </p>
          ) : !ticket ? (
            <Loader variant="inline" label="Chargement du ticket…" />
          ) : (
            <div className="space-y-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <TicketStatusBadge status={ticket.status} />
                  <span className="rounded bg-[var(--slate-800)] px-2 py-0.5 text-[11px] font-medium text-[var(--slate-300)]">
                    {ERROR_SOURCE_LABEL[ticket.source]}
                  </span>
                  {ticket.reopened_count > 0 && (
                    <span className="rounded bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-[var(--accent-red-text)]">
                      Réouvert {ticket.reopened_count}×
                    </span>
                  )}
                </div>
                <h2 className="mt-3 break-words text-base font-semibold text-[var(--slate-200)]">
                  {ticket.message}
                </h2>
                {ticket.route && (
                  <p className="mt-1 break-all font-mono text-xs text-[var(--slate-500)]">{ticket.route}</p>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Occurrences", value: ticket.occurrence_count.toLocaleString("fr-FR") },
                  { label: "Étudiants touchés", value: ticket.affected_user_count.toLocaleString("fr-FR") },
                  { label: "Première fois", value: formatDateTime(ticket.first_seen_at) },
                  { label: "Dernière fois", value: formatDateTime(ticket.last_seen_at) },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg border border-[var(--slate-800)] bg-[var(--slate-900)] p-3">
                    <dt className="text-[10px] uppercase tracking-wider text-[var(--slate-500)]">{s.label}</dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-[var(--slate-200)]">{s.value}</dd>
                  </div>
                ))}
              </dl>

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">Statut</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TICKET_STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={ticket.status === s || saving !== null}
                      onClick={() => patch({ status: s }, s)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${STATUS_BUTTON_STYLE[s]}`}
                    >
                      {saving === s && <Spinner size="xs" />}
                      {TICKET_STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
                {ticket.status === "resolved" && ticket.resolved_at && (
                  <p className="mt-2 text-xs text-[var(--slate-500)]">
                    Résolu le {formatDateTime(ticket.resolved_at)}
                    {ticket.resolver?.full_name ? ` par ${ticket.resolver.full_name}` : ""} — il se
                    rouvrira automatiquement si l&apos;erreur réapparaît.
                  </p>
                )}
                {ticket.status === "ignored" && (
                  <p className="mt-2 text-xs text-[var(--slate-500)]">
                    Ignoré : les nouvelles occurrences sont comptées mais ne rouvrent pas le ticket.
                  </p>
                )}
              </section>

              <section>
                <label
                  htmlFor="error-ticket-note"
                  className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]"
                >
                  Note interne
                </label>
                <textarea
                  id="error-ticket-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={4000}
                  rows={3}
                  placeholder="Cause identifiée, correctif prévu…"
                  className="mt-2 w-full rounded-lg border border-[var(--slate-700)] bg-[var(--slate-900)] px-3 py-2 text-sm text-[var(--slate-200)] placeholder:text-[var(--slate-600)] focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!noteChanged || saving !== null}
                  onClick={() => patch({ admin_note: note }, "note")}
                  className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[var(--slate-800)] px-4 py-2 text-xs font-semibold text-[var(--slate-200)] hover:bg-[var(--slate-700)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving === "note" && <Spinner size="xs" />}
                  Enregistrer la note
                </button>
              </section>

              {saveError && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                  {saveError}
                </p>
              )}

              {ticket.stack && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
                    Trace (stack)
                  </h3>
                  <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--slate-900)] p-3 text-[11px] leading-relaxed text-[var(--slate-300)]">
                    {ticket.stack}
                  </pre>
                </section>
              )}

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
                  Dernières occurrences ({ticket.occurrences.length})
                </h3>
                <ul className="mt-2 space-y-2">
                  {ticket.occurrences.map((o) => (
                    <li key={o.id} className="rounded-lg border border-[var(--slate-800)] bg-[var(--slate-900)] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--slate-300)]">
                          {o.profile?.full_name ?? o.profile?.email ?? (o.user_id ? "Utilisateur" : "Visiteur anonyme")}
                          {o.profile?.email && o.profile.full_name && (
                            <span className="ml-1 text-[var(--slate-500)]">({o.profile.email})</span>
                          )}
                        </span>
                        <span className="tabular-nums text-[var(--slate-500)]">{formatDateTime(o.created_at)}</span>
                      </div>
                      {Object.keys(o.context).length > 0 && (
                        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-[11px] text-[var(--slate-500)]">
                          {JSON.stringify(o.context, null, 2)}
                        </pre>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
