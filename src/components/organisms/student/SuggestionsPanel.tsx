"use client";

import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { StarRating } from "@/components/atoms/StarRating";
import { SuggestionStatusBadge } from "@/components/atoms/SuggestionStatusBadge";
import {
  SUGGESTION_CATEGORIES,
  SUGGESTION_CATEGORY_LABEL,
  SUGGESTION_LIMITS,
  SuggestionCreateSchema,
  type StudentSuggestion,
  type SuggestionCategory,
} from "@/lib/suggestions";
import { APP_TIME_ZONE } from "@/lib/dates";

interface SuggestionsPanelProps {
  initialSuggestions: StudentSuggestion[];
  initialRemaining: number;
}

type FormStatus = "idle" | "loading" | "success" | "error";

export function SuggestionsPanel({ initialSuggestions, initialRemaining }: SuggestionsPanelProps) {
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [remaining, setRemaining] = useState(initialRemaining);
  const [category, setCategory] = useState<SuggestionCategory>("fonctionnalite");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState(0);
  const [status, setStatus] = useState<FormStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const trimmedLength = message.trim().length;
  const limitReached = remaining <= 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const payload = { category, message, rating: rating > 0 ? rating : null };
    const parsed = SuggestionCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setStatus("error");
      setErrorMessage(
        `Votre message doit contenir entre ${SUGGESTION_LIMITS.messageMin} et ${SUGGESTION_LIMITS.messageMax} caractères.`
      );
      return;
    }

    setStatus("loading");
    try {
      const res = await fetch("/api/student/suggestions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as {
        data?: StudentSuggestion;
        remainingToday?: number;
        error?: string;
      };

      if (res.status === 429) {
        setRemaining(0);
        setStatus("error");
        setErrorMessage(
          `Vous avez atteint la limite de ${SUGGESTION_LIMITS.perDay} suggestions par jour. Merci, revenez demain !`
        );
        return;
      }
      if (!res.ok || !json.data) {
        setStatus("error");
        setErrorMessage("Votre suggestion n'a pas pu être envoyée. Veuillez réessayer.");
        return;
      }

      const created = json.data;
      setSuggestions((prev) => [created, ...prev]);
      setRemaining(json.remainingToday ?? Math.max(0, remaining - 1));
      setMessage("");
      setRating(0);
      setStatus("success");
    } catch {
      setStatus("error");
      setErrorMessage("Erreur réseau. Vérifiez votre connexion et réessayez.");
    }
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-5"
      >
        <div>
          <label htmlFor="suggestion-category" className="text-xs font-semibold text-[var(--slate-300)]">
            Sujet
          </label>
          <select
            id="suggestion-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as SuggestionCategory)}
            className="mt-1.5 w-full rounded-lg border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-2 text-sm text-[var(--slate-200)]"
          >
            {SUGGESTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {SUGGESTION_CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="suggestion-message" className="text-xs font-semibold text-[var(--slate-300)]">
            Votre suggestion
          </label>
          <textarea
            id="suggestion-message"
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (status !== "loading") setStatus("idle");
            }}
            maxLength={SUGGESTION_LIMITS.messageMax}
            rows={5}
            placeholder="Ex. : J'aimerais pouvoir refaire une tâche précise de l'expression orale sans repasser les trois…"
            className="mt-1.5 w-full resize-y rounded-lg border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-2 text-sm leading-relaxed text-[var(--slate-200)] placeholder:text-[var(--slate-600)]"
          />
          <p
            className={`mt-1 text-right text-[11px] tabular-nums ${
              trimmedLength > 0 && trimmedLength < SUGGESTION_LIMITS.messageMin
                ? "text-[var(--accent-amber-text)]"
                : "text-[var(--slate-500)]"
            }`}
          >
            {trimmedLength} / {SUGGESTION_LIMITS.messageMax}
            {trimmedLength > 0 && trimmedLength < SUGGESTION_LIMITS.messageMin
              ? ` — minimum ${SUGGESTION_LIMITS.messageMin} caractères`
              : ""}
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold text-[var(--slate-300)]">
            Votre satisfaction globale <span className="font-normal text-[var(--slate-500)]">(facultatif)</span>
          </p>
          <div className="mt-1.5">
            <StarRating value={rating} onChange={setRating} size="lg" />
          </div>
        </div>

        {errorMessage && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
            {errorMessage}
          </p>
        )}
        {status === "success" && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-[var(--accent-emerald-text)]">
            Merci ! Votre suggestion a bien été envoyée à l&apos;équipe.
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[var(--slate-500)]">
            {limitReached
              ? "Limite quotidienne atteinte — revenez demain."
              : `${remaining} suggestion${remaining > 1 ? "s" : ""} possible${remaining > 1 ? "s" : ""} aujourd'hui`}
          </p>
          <Button
            type="submit"
            size="sm"
            loading={status === "loading"}
            loadingText="Envoi…"
            disabled={limitReached || trimmedLength < SUGGESTION_LIMITS.messageMin}
          >
            Envoyer ma suggestion
          </Button>
        </div>
      </form>

      <section>
        <h2 className="text-sm font-semibold text-[var(--slate-200)]">Mes suggestions envoyées</h2>
        {suggestions.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--slate-700)] px-4 py-8 text-center text-sm text-[var(--slate-500)]">
            Vous n&apos;avez encore envoyé aucune suggestion.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {suggestions.map((s) => (
              <li key={s.id} className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <SuggestionStatusBadge status={s.status} audience="student" />
                  <span className="rounded bg-[var(--slate-800)] px-2 py-0.5 text-[11px] font-medium text-[var(--slate-300)]">
                    {SUGGESTION_CATEGORY_LABEL[s.category]}
                  </span>
                  {s.rating !== null && <StarRating value={s.rating} size="sm" />}
                  <span className="ml-auto text-xs text-[var(--slate-500)]">
                    {new Date(s.created_at).toLocaleDateString("fr-FR", { timeZone: APP_TIME_ZONE })}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--slate-300)]">{s.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
