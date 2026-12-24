"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useExamTimer } from "@/hooks/useExamTimer";
import { Button } from "@/components/atoms/Button";
import { BackButton } from "@/components/atoms/BackButton";
import type { Exam } from "@/lib/admin/types";
import { saveDraft, submitAttempt } from "@/lib/student/submitAttempt";

interface SimulationEditorProps {
  exam: Exam;
  submissionId: string;
  initialDraft: string;
  initialWordCount: number;
}

function countWords(text: string): number {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
}

const ACCENTS = ["é", "è", "à", "ç", "ù", "œ", "«", "»"];

function sessionKey(submissionId: string) {
  return `exam_draft_${submissionId}`;
}

export function SimulationEditor({
  exam,
  submissionId,
  initialDraft,
  initialWordCount,
}: SimulationEditorProps) {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // First render must match the server's HTML, so sessionStorage is only read in
  // the mount effect below.
  const [draft, setDraft] = useState(initialDraft);

  const [wordCount, setWordCount] = useState(() => countWords(draft));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved">("saved");
  const [showRecoveryBanner, setShowRecoveryBanner] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const autosaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { timeLeft, isExpired } = useExamTimer(exam.max_duration);

  // Restore a longer draft from sessionStorage on mount, with a recovery banner
  useEffect(() => {
    const saved = sessionStorage.getItem(sessionKey(submissionId));
    if (saved && saved.length > initialDraft.length) {
      setDraft(saved);
      setWordCount(countWords(saved));
      setShowRecoveryBanner(true);
      const id = setTimeout(() => setShowRecoveryBanner(false), 5000);
      return () => clearTimeout(id);
    }
  }, [submissionId, initialDraft]);

  const submitDraft = useCallback(
    async (forceDraft?: string) => {
      if (isLocked || isSubmitting) return;
      setIsSubmitting(true);
      setSubmitFailed(false);

      const textToSave = forceDraft ?? draft;

      const submitted = await submitAttempt(`/api/student/submissions/${submissionId}`, {
        userDraft: textToSave,
        wordCount: countWords(textToSave),
      });
      if (!submitted) {
        // handleChange already keeps a copy in sessionStorage; let the student retry.
        setIsSubmitting(false);
        setSubmitFailed(true);
        return;
      }

      // Clear local backup on successful submit
      sessionStorage.removeItem(sessionKey(submissionId));

      setIsLocked(true);
      router.push(`/dashboard/history/${submissionId}`);
    },
    [draft, isLocked, isSubmitting, submissionId, router]
  );

  // Auto-submit when timer expires. After a failed send the student retries by
  // hand, otherwise this would loop while offline.
  useEffect(() => {
    if (isExpired && !isLocked && !submitFailed) {
      submitDraft();
    }
  }, [isExpired, isLocked, submitFailed, submitDraft]);

  // Debounced autosave to server + immediate save to sessionStorage
  function handleChange(value: string) {
    setDraft(value);
    setWordCount(countWords(value));
    setSaveStatus("unsaved");

    // Persist to sessionStorage immediately as a local backup
    sessionStorage.setItem(sessionKey(submissionId), value);

    if (autosaveRef.current) clearTimeout(autosaveRef.current);
    autosaveRef.current = setTimeout(async () => {
      setSaveStatus("saving");
      const saved = await saveDraft(`/api/student/submissions/${submissionId}`, {
        userDraft: value,
        wordCount: countWords(value),
      });
      setSaveStatus(saved ? "saved" : "unsaved");
    }, 30000);
  }

  // Insert an accented character at the textarea cursor position
  function insertAccent(char: string) {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.setRangeText(char, start, end, "end");
    handleChange(el.value);
    el.focus();
  }

  const isUnderMinWords = wordCount < exam.min_words;

  return (
    <div className="flex h-screen flex-col bg-[var(--slate-950)]">
      {/* Recovery banner */}
      {showRecoveryBanner && (
        <div className="shrink-0 bg-green-600/20 border-b border-green-500/30 px-6 py-2 text-center text-xs font-medium text-green-400">
          Session récupérée avec succès (Sauvegardé localement)
        </div>
      )}

      {submitFailed && (
        <div role="alert" className="shrink-0 border-b border-red-500/30 bg-red-500/10 px-6 py-2 text-center text-xs font-medium text-red-400">
          Votre copie n&apos;a pas pu être envoyée, mais votre texte est conservé sur cet appareil. Vérifiez
          votre connexion, puis cliquez de nouveau sur « Soumettre mon évaluation ».
        </div>
      )}

      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-[var(--slate-800)] bg-[var(--slate-900)] px-6 py-3 shrink-0">
        <div className="flex items-center gap-4">
          <BackButton href="/dashboard/exams" label="Portail des simulations" />
          <div>
            <h1 className="text-sm font-semibold text-[var(--brand-white)] truncate max-w-xs">
              {exam.title}
            </h1>
            <p className="text-xs text-[var(--slate-500)]">
              {exam.exam_type} · {exam.section.replace("_", " ")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          {/* Word count */}
          <div className="text-right">
            <p
              className={`text-sm font-bold ${isUnderMinWords ? "text-[var(--brand-red)]" : "text-green-400"}`}
            >
              {wordCount} mots
            </p>
            <p className="text-xs text-[var(--slate-500)]">min. {exam.min_words}</p>
          </div>

          {/* Timer */}
          <div className="text-right">
            <p
              className={`text-lg font-mono font-bold ${isExpired ? "text-[var(--brand-red)]" : "text-[var(--brand-white)]"}`}
            >
              {timeLeft}
            </p>
            <p className="text-xs text-[var(--slate-500)]">temps restant</p>
          </div>

          {/* Save status */}
          <span className="text-xs text-[var(--slate-500)]">
            {saveStatus === "saving" ? "Sauvegarde..." : saveStatus === "saved" ? "Sauvegardé" : "Non sauvegardé"}
          </span>

          {/* Submit */}
          <Button
            size="sm"
            onClick={() => submitDraft()}
            loading={isSubmitting}
            disabled={isLocked}
          >
            Soumettre mon évaluation
          </Button>
        </div>
      </div>

      {/* Split pane */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Prompt */}
        <div className="w-1/2 overflow-y-auto border-r border-[var(--slate-800)] bg-[var(--slate-900)] p-6">
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-widest text-[var(--slate-500)]">
            Sujet
          </h2>
          <div className="prose prose-invert prose-sm max-w-none text-[var(--slate-300)] leading-relaxed whitespace-pre-wrap">
            {exam.prompt_text}
          </div>
        </div>

        {/* Right: Editor */}
        <div className="flex w-1/2 flex-col">
          <div className="border-b border-[var(--slate-800)] bg-[var(--slate-900)] px-4 py-2 flex items-center justify-between">
            <p className="text-xs text-[var(--slate-500)]">Votre réponse</p>
            {/* French accent bar */}
            <div className="flex items-center gap-1">
              {ACCENTS.map((char) => (
                <button
                  key={char}
                  type="button"
                  onClick={() => insertAccent(char)}
                  disabled={isLocked || isExpired}
                  className="rounded px-2 py-0.5 text-sm font-medium text-[var(--slate-300)] bg-[var(--slate-800)] hover:bg-[var(--slate-700)] hover:text-[var(--brand-white)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  title={`Insérer ${char}`}
                >
                  {char}
                </button>
              ))}
            </div>
          </div>
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => handleChange(e.target.value)}
            disabled={isLocked || isExpired}
            placeholder="Commencez à rédiger votre réponse ici..."
            className="flex-1 resize-none bg-[var(--slate-950)] p-6 text-sm text-[var(--slate-200)] placeholder-[var(--slate-700)] focus:outline-none disabled:opacity-60 leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
}
