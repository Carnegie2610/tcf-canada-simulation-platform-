"use client";

import { useEffect, useState } from "react";
import { Loader } from "@/components/atoms/Loader";
import { PaginationBar } from "@/components/atoms/PaginationBar";
import {
  OUTCOME_LABELS,
  QUESTION_FILTER_LABELS,
  type ChatbotQuestionRow,
  type ChatbotStatsView,
} from "@/lib/chatbot/admin";
import { CHATBOT_QUESTION_FILTERS, type ChatbotQuestionFilter, type ChatOutcome } from "@/lib/chatbot/schemas";
import { APP_TIME_ZONE } from "@/lib/dates";

export interface ChatbotQuestionsResponse {
  data: ChatbotQuestionRow[];
  total: number;
  page: number;
  pageSize: number;
  stats: ChatbotStatsView;
}

const OUTCOME_STYLE: Record<ChatOutcome, string> = {
  answered: "bg-emerald-500/10 text-[var(--accent-emerald-text)]",
  off_topic: "bg-amber-500/10 text-[var(--accent-amber-text)]",
  no_match: "bg-red-500/10 text-[var(--accent-red-text)]",
  error: "bg-red-500/10 text-[var(--accent-red-text)]",
};

const FILTER_HINT: Record<ChatbotQuestionFilter, string> = {
  all: "Toutes les questions posées à l'assistant, les plus récentes d'abord.",
  off_topic: "Questions jugées hors sujet par l'assistant.",
  unanswered:
    "Rien de pertinent n'a été trouvé dans la base (ou erreur) : ce sont les informations à ajouter en priorité.",
  negative: "Réponses notées 👎 par les visiteurs : vérifiez-les et complétez la base si besoin.",
};

export function ChatbotQuestionsTab({ onStats }: { onStats?: (stats: ChatbotStatsView) => void }) {
  const [filter, setFilter] = useState<ChatbotQuestionFilter>("all");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ChatbotQuestionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/admin/chatbot/questions?${new URLSearchParams({ filter, page: String(page) }).toString()}`)
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as (ChatbotQuestionsResponse & { error?: string }) | null;
        if (cancelled) return;
        if (!res.ok || !json || !json.data) {
          setError(json?.error ?? "Impossible de charger les questions.");
          return;
        }
        setResult(json);
        onStats?.(json.stats);
      })
      .catch(() => !cancelled && setError("Erreur réseau."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filter, page, onStats]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer les questions">
        {CHATBOT_QUESTION_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => {
              setFilter(f);
              setPage(1);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              filter === f
                ? "border-[var(--brand-red)]/40 bg-[var(--brand-red)]/10 text-[var(--accent-red-text)]"
                : "border-[var(--slate-700)] text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
            }`}
          >
            {QUESTION_FILTER_LABELS[f]}
          </button>
        ))}
      </div>
      <p className="text-xs text-[var(--slate-500)]">{FILTER_HINT[filter]}</p>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
      )}

      {loading && !result ? (
        <Loader variant="inline" label="Chargement des questions…" />
      ) : result && result.data.length === 0 ? (
        <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-10 text-center text-sm text-[var(--slate-500)]">
          Aucune question pour ce filtre.
        </div>
      ) : (
        <div className={`space-y-2 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {result?.data.map((q) => (
            <details key={q.id} className="group rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${OUTCOME_STYLE[q.outcome]}`}>
                  {OUTCOME_LABELS[q.outcome]}
                </span>
                {q.feedback !== null && (
                  <span aria-label={q.feedback === 1 ? "Noté utile" : "Noté pas utile"}>
                    {q.feedback === 1 ? "👍" : "👎"}
                  </span>
                )}
                <span className="min-w-0 flex-1 break-words text-sm text-[var(--slate-200)]">{q.question}</span>
                <span className="text-xs text-[var(--slate-500)]">
                  {new Date(q.created_at).toLocaleString("fr-FR", { timeZone: APP_TIME_ZONE, dateStyle: "short", timeStyle: "short" })}
                </span>
              </summary>
              <div className="mt-3 space-y-2 border-t border-[var(--slate-800)] pt-3">
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--slate-400)]">
                  {q.answer}
                </p>
                <p className="text-[11px] text-[var(--slate-500)]">
                  {q.user_id ? "Étudiant connecté" : "Visiteur anonyme"}
                  {q.top_similarity !== null && ` · pertinence max. ${q.top_similarity.toFixed(2)}`}
                </p>
              </div>
            </details>
          ))}
          {result && (
            <PaginationBar total={result.total} page={page} pageSize={result.pageSize} onPageChange={setPage} />
          )}
        </div>
      )}
    </div>
  );
}
