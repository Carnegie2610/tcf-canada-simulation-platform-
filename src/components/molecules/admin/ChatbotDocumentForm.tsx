"use client";

import { useState } from "react";
import { Spinner } from "@/components/atoms/Loader";
import { CHATBOT_LIMITS } from "@/lib/chatbot/config";

interface ChatbotDocumentFormProps {
  initial?: { title: string; content: string };
  submitLabel: string;
  onSubmit: (value: { title: string; content: string }) => Promise<string | null>;
  onCancel: () => void;
}

/** Create / edit an admin-written knowledge-base document. */
export function ChatbotDocumentForm({ initial, submitLabel, onSubmit, onCancel }: ChatbotDocumentFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = title.trim().length >= 3 && content.trim().length >= 10;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    const err = await onSubmit({ title: title.trim(), content: content.trim() });
    setSaving(false);
    if (err) setError(err);
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4">
      <div>
        <label htmlFor="chatbot-doc-title" className="text-xs font-semibold text-[var(--slate-400)]">
          Titre (la question ou le sujet)
        </label>
        <input
          id="chatbot-doc-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={CHATBOT_LIMITS.documentTitleMax}
          placeholder="Ex. : Peut-on payer en plusieurs fois ?"
          className="mt-1 w-full rounded-lg border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-2 text-sm text-[var(--slate-200)]"
        />
      </div>
      <div>
        <label htmlFor="chatbot-doc-content" className="text-xs font-semibold text-[var(--slate-400)]">
          Contenu (la réponse exacte que l&apos;assistant pourra utiliser)
        </label>
        <textarea
          id="chatbot-doc-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={CHATBOT_LIMITS.documentContentMax}
          rows={6}
          className="mt-1 w-full resize-y rounded-lg border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-2 text-sm text-[var(--slate-200)]"
        />
        <p className="mt-1 text-right text-[11px] tabular-nums text-[var(--slate-500)]">
          {content.length} / {CHATBOT_LIMITS.documentContentMax}
        </p>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!valid || saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-red)] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving && <Spinner size="xs" />}
          {saving ? "Enregistrement…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-[var(--slate-700)] px-4 py-2 text-xs font-semibold text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
