"use client";

import { useEffect, useState } from "react";
import { Loader, Spinner } from "@/components/atoms/Loader";
import { PaginationBar } from "@/components/atoms/PaginationBar";
import { StarRating } from "@/components/atoms/StarRating";
import { SuggestionStatusBadge } from "@/components/atoms/SuggestionStatusBadge";
import {
  SUGGESTION_CATEGORIES,
  SUGGESTION_CATEGORY_LABEL,
  SUGGESTION_LIMITS,
  SUGGESTION_STATUSES,
  SUGGESTION_STATUS_LABEL,
  type AdminSuggestion,
  type AdminSuggestionListResponse,
  type SuggestionCategory,
  type SuggestionStatus,
} from "@/lib/suggestions";
import { APP_TIME_ZONE } from "@/lib/dates";

const PAGE_SIZE = 25;

function SuggestionEditor({
  suggestion,
  onSaved,
}: {
  suggestion: AdminSuggestion;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<SuggestionStatus>(suggestion.status);
  const [note, setNote] = useState(suggestion.admin_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = status !== suggestion.status || note.trim() !== (suggestion.admin_note ?? "");

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/suggestions/${suggestion.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status, admin_note: note.trim() ? note.trim() : null }),
      });
      if (!res.ok) {
        setError("Enregistrement impossible. Réessayez.");
        return;
      }
      onSaved();
    } catch {
      setError("Erreur réseau.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-[var(--slate-800)] pt-4">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Statut de la suggestion">
        {SUGGESTION_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={status === s}
            onClick={() => setStatus(s)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              status === s
                ? "border-[var(--brand-red)]/40 bg-[var(--brand-red)]/10 text-[var(--accent-red-text)]"
                : "border-[var(--slate-700)] text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
            }`}
          >
            {SUGGESTION_STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor={`note-${suggestion.id}`} className="text-xs font-semibold text-[var(--slate-400)]">
          Note interne (non visible par l&apos;étudiant)
        </label>
        <textarea
          id={`note-${suggestion.id}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={SUGGESTION_LIMITS.noteMax}
          rows={2}
          className="mt-1 w-full resize-y rounded-lg border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-2 text-sm text-[var(--slate-200)]"
        />
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
      <button
        type="button"
        onClick={save}
        disabled={!dirty || saving}
        className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-red)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving && <Spinner size="xs" />}
        {saving ? "Enregistrement…" : "Enregistrer"}
      </button>
    </div>
  );
}

export function SuggestionBoard() {
  const [status, setStatus] = useState<SuggestionStatus>("new");
  const [category, setCategory] = useState<SuggestionCategory | "all">("all");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AdminSuggestionListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ status, page: String(page), pageSize: String(PAGE_SIZE) });
    if (category !== "all") qs.set("category", category);

    fetch(`/api/admin/suggestions?${qs.toString()}`)
      .then((res) => res.json())
      .then((json: Partial<AdminSuggestionListResponse> & { error?: string }) => {
        if (cancelled) return;
        if (json.error || !json.data) {
          setError(json.error ?? "Impossible de charger les suggestions.");
          return;
        }
        setResult(json as AdminSuggestionListResponse);
      })
      .catch(() => !cancelled && setError("Erreur réseau."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [status, category, page, refreshKey]);

  const counts = result?.counts;

  return (
    <div className="w-full max-w-6xl px-4 py-8 md:px-8">
      <h1 className="font-display text-2xl font-bold text-[var(--brand-white)]">Suggestions des étudiants</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--slate-400)]">
        Idées et retours envoyés depuis l&apos;espace étudiant (« Vos suggestions »). Changez le statut
        pour que l&apos;étudiant voie que sa suggestion a été lue, prévue ou réalisée.
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Statut des suggestions">
        {SUGGESTION_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => {
              setStatus(s);
              setPage(1);
              setOpenId(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              status === s
                ? "border-[var(--brand-red)]/40 bg-[var(--brand-red)]/10 text-[var(--accent-red-text)]"
                : "border-[var(--slate-700)] text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
            }`}
          >
            {SUGGESTION_STATUS_LABEL[s]}
            {counts && (
              <span className="rounded-full bg-[var(--slate-800)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--slate-400)]">
                {counts[s]}
              </span>
            )}
          </button>
        ))}

        <label className="ml-auto flex items-center gap-2 text-xs text-[var(--slate-400)]">
          Sujet
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as SuggestionCategory | "all");
              setPage(1);
            }}
            className="rounded-lg border border-[var(--slate-700)] bg-[var(--slate-900)] px-2 py-1.5 text-xs text-[var(--slate-200)]"
          >
            <option value="all">Tous</option>
            {SUGGESTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {SUGGESTION_CATEGORY_LABEL[c]}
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
          <Loader variant="inline" label="Chargement des suggestions…" />
        ) : result && result.data.length === 0 ? (
          <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-10 text-center text-sm text-[var(--slate-500)]">
            Aucune suggestion « {SUGGESTION_STATUS_LABEL[status]} ».
          </div>
        ) : (
          <div className={`space-y-2 transition-opacity ${loading ? "opacity-50" : ""}`}>
            {result?.data.map((s) => (
              <div key={s.id} className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <SuggestionStatusBadge status={s.status} />
                  <span className="rounded bg-[var(--slate-800)] px-2 py-0.5 text-[11px] font-medium text-[var(--slate-300)]">
                    {SUGGESTION_CATEGORY_LABEL[s.category]}
                  </span>
                  {s.rating !== null && <StarRating value={s.rating} size="sm" />}
                  <span className="ml-auto text-xs text-[var(--slate-500)]">
                    {new Date(s.created_at).toLocaleString("fr-FR", { timeZone: APP_TIME_ZONE, dateStyle: "short", timeStyle: "short" })}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--slate-200)]">{s.message}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--slate-500)]">
                  <span>
                    {s.author?.full_name ?? "Étudiant"}
                    {s.author?.email ? ` · ${s.author.email}` : ""}
                  </span>
                  {s.admin_note && openId !== s.id && (
                    <span className="italic text-[var(--slate-400)]">Note : {s.admin_note}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenId(openId === s.id ? null : s.id)}
                    className="ml-auto rounded-lg border border-[var(--slate-700)] px-3 py-1 text-xs font-semibold text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
                  >
                    {openId === s.id ? "Fermer" : "Traiter"}
                  </button>
                </div>
                {openId === s.id && (
                  <SuggestionEditor
                    suggestion={s}
                    onSaved={() => {
                      setOpenId(null);
                      setRefreshKey((k) => k + 1);
                    }}
                  />
                )}
              </div>
            ))}
            {result && (
              <PaginationBar total={result.total} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
