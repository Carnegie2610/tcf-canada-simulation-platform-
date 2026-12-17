"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader } from "@/components/atoms/Loader";
import { PaginationBar } from "@/components/atoms/PaginationBar";
import { TicketStatusBadge } from "@/components/atoms/TicketStatusBadge";
import { ErrorTicketDrawer } from "@/components/organisms/admin/ErrorTicketDrawer";
import {
  ERROR_SOURCES,
  ERROR_SOURCE_LABEL,
  TICKET_STATUSES,
  TICKET_STATUS_LABEL,
  formatRelativeFr,
  type ErrorSource,
  type ErrorTicketListResponse,
  type TicketStatus,
} from "@/lib/logging/errorTickets";
import { APP_TIME_ZONE } from "@/lib/dates";

const PAGE_SIZE = 25;

export function ErrorTicketBoard() {
  const [status, setStatus] = useState<TicketStatus>("open");
  const [source, setSource] = useState<ErrorSource | "all">("all");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ErrorTicketListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ status, page: String(page), pageSize: String(PAGE_SIZE) });
    if (source !== "all") qs.set("source", source);

    fetch(`/api/admin/error-tickets?${qs.toString()}`)
      .then((res) => res.json())
      .then((json: Partial<ErrorTicketListResponse> & { error?: string }) => {
        if (cancelled) return;
        if (json.error || !json.data) {
          setError(json.error ?? "Impossible de charger les tickets.");
          return;
        }
        setResult(json as ErrorTicketListResponse);
      })
      .catch(() => !cancelled && setError("Erreur réseau."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [status, source, page, refreshKey]);

  const closeDrawer = useCallback(() => setSelectedId(null), []);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const counts = result?.counts;

  return (
    <div className="w-full max-w-6xl px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--brand-white)]">Tickets d&apos;erreurs</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--slate-400)]">
            Chaque bug de la plateforme (API, pages, navigateur, évaluation IA) devient un ticket. Les
            répétitions d&apos;une même erreur sont regroupées ; un ticket résolu se rouvre tout seul si
            l&apos;erreur revient.
          </p>
        </div>
        <Link
          href="/admin/pipeline-logs/historique"
          className="rounded-lg border border-[var(--slate-700)] px-3 py-1.5 text-xs font-semibold text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
        >
          Journal brut des évaluations IA →
        </Link>
      </div>

      {/* Status tabs */}
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Statut des tickets">
        {TICKET_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              status === s
                ? "border-[var(--brand-red)]/40 bg-[var(--brand-red)]/10 text-[var(--accent-red-text)]"
                : "border-[var(--slate-700)] text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
            }`}
          >
            {TICKET_STATUS_LABEL[s]}
            {counts && (
              <span className="rounded-full bg-[var(--slate-800)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--slate-400)]">
                {counts[s]}
              </span>
            )}
          </button>
        ))}

        <label className="ml-auto flex items-center gap-2 text-xs text-[var(--slate-400)]">
          Origine
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value as ErrorSource | "all");
              setPage(1);
            }}
            className="rounded-lg border border-[var(--slate-700)] bg-[var(--slate-900)] px-2 py-1.5 text-xs text-[var(--slate-200)]"
          >
            <option value="all">Toutes</option>
            {ERROR_SOURCES.map((s) => (
              <option key={s} value={s}>
                {ERROR_SOURCE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          {error}
        </p>
      )}

      <div className="mt-6">
        {loading && !result ? (
          <Loader variant="inline" label="Chargement des tickets…" />
        ) : result && result.data.length === 0 ? (
          <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-10 text-center text-sm text-[var(--slate-500)]">
            Aucun ticket « {TICKET_STATUS_LABEL[status]} »{status === "open" ? " — tout va bien 🎉" : ""}.
          </div>
        ) : (
          <div className={`space-y-2 transition-opacity ${loading ? "opacity-50" : ""}`}>
            {result?.data.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className="block w-full rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4 text-left transition-colors hover:border-[var(--slate-600)] hover:bg-[var(--slate-800)]/60"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <TicketStatusBadge status={t.status} />
                  <span className="rounded bg-[var(--slate-800)] px-2 py-0.5 text-[11px] font-medium text-[var(--slate-300)]">
                    {ERROR_SOURCE_LABEL[t.source]}
                  </span>
                  {t.reopened_count > 0 && (
                    <span className="rounded bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-[var(--accent-red-text)]">
                      Réouvert
                    </span>
                  )}
                  <span className="ml-auto text-xs text-[var(--slate-500)]">
                    {formatRelativeFr(t.last_seen_at)}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 break-words text-sm font-medium text-[var(--slate-200)]">
                  {t.message}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--slate-500)]">
                  {t.route && <span className="break-all font-mono">{t.route}</span>}
                  <span className="tabular-nums">
                    {t.occurrence_count.toLocaleString("fr-FR")} occurrence{t.occurrence_count > 1 ? "s" : ""}
                  </span>
                  <span className="tabular-nums">
                    {t.affected_user_count} étudiant{t.affected_user_count > 1 ? "s" : ""} touché
                    {t.affected_user_count > 1 ? "s" : ""}
                  </span>
                  <span>Depuis le {new Date(t.first_seen_at).toLocaleDateString("fr-FR", { timeZone: APP_TIME_ZONE })}</span>
                </div>
              </button>
            ))}
            {result && (
              <PaginationBar total={result.total} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
            )}
          </div>
        )}
      </div>

      <ErrorTicketDrawer ticketId={selectedId} onClose={closeDrawer} onChanged={refresh} />
    </div>
  );
}
