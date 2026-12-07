"use client";

import Link from "next/link";
import type { UiMessage } from "@/lib/chatbot/widget";

interface ChatMessageBubbleProps {
  message: UiMessage;
  whatsappUrl: string;
  onFeedback?: (message: UiMessage, value: 1 | -1) => void;
  onNavigate?: () => void;
}

/** One chat message. Text is rendered as plain text (never HTML). */
export function ChatMessageBubble({ message, whatsappUrl, onFeedback, onNavigate }: ChatMessageBubbleProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-blue-600 px-3.5 py-2 text-sm text-white">
          {message.content}
        </p>
      </div>
    );
  }

  const canRate = Boolean(message.questionId && message.feedbackToken && onFeedback);

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md border border-[var(--slate-700)] bg-[var(--slate-800)] px-3.5 py-2 text-sm leading-relaxed text-[var(--slate-200)]">
        {message.content}
      </p>

      {(message.suggestedLink || message.suggestWhatsapp) && (
        <div className="flex flex-wrap gap-2">
          {message.suggestedLink && (
            <Link
              href={message.suggestedLink.href}
              onClick={onNavigate}
              className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-[var(--accent-blue-text)] hover:bg-blue-500/20"
            >
              {message.suggestedLink.label} →
            </Link>
          )}
          {message.suggestWhatsapp && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-[var(--accent-emerald-text)] hover:bg-emerald-500/20"
            >
              Parler à un conseiller (WhatsApp)
            </a>
          )}
        </div>
      )}

      {canRate && (
        <div className="flex items-center gap-1" role="group" aria-label="Cette réponse vous a-t-elle aidé ?">
          {([1, -1] as const).map((value) => {
            const selected = message.feedback === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                aria-label={value === 1 ? "Réponse utile" : "Réponse pas utile"}
                onClick={() => onFeedback?.(message, value)}
                className={`rounded-md px-1.5 py-0.5 text-sm transition-opacity ${
                  selected
                    ? "bg-[var(--slate-700)] opacity-100"
                    : message.feedback
                      ? "opacity-30 hover:opacity-70"
                      : "opacity-60 hover:opacity-100"
                }`}
              >
                {value === 1 ? "👍" : "👎"}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
