"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChatMessageBubble } from "@/components/molecules/chatbot/ChatMessageBubble";
import { Spinner } from "@/components/atoms/Loader";
import { buildWhatsAppUrl } from "@/lib/constants/contact";
import { capture } from "@/lib/posthog";
import { CHATBOT_LIMITS, CHATBOT_SUGGESTED_QUESTIONS } from "@/lib/chatbot/config";
import {
  CHATBOT_MAX_STORED_MESSAGES,
  CHATBOT_STORAGE_KEY,
  buildRequestHistory,
  parseStoredConversation,
  toAssistantMessage,
  type UiMessage,
} from "@/lib/chatbot/widget";

const WHATSAPP_URL = buildWhatsAppUrl("Bonjour Objectif 4C2, j'ai une question :");

const GREETING =
  "Bonjour 👋 Je suis l'assistant d'Objectif 4C2. Posez-moi vos questions sur les forfaits, le TEF/TCF Canada, " +
  "la correction par IA ou le coaching.";

const NETWORK_ERROR =
  "Je n'arrive pas à répondre pour le moment. Réessayez dans un instant, ou écrivez à un conseiller sur WhatsApp.";

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readStored(): UiMessage[] {
  try {
    return parseStoredConversation(window.sessionStorage.getItem(CHATBOT_STORAGE_KEY));
  } catch {
    return [];
  }
}

interface ChatbotPanelProps {
  onClose: () => void;
}

export function ChatbotPanel({ onClose }: ChatbotPanelProps) {
  const [messages, setMessages] = useState<UiMessage[]>(readStored);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  // Persist the conversation for this tab only (sessionStorage — no cookie).
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        CHATBOT_STORAGE_KEY,
        JSON.stringify(messages.slice(-CHATBOT_MAX_STORED_MESSAGES))
      );
    } catch {
      // storage full / disabled: the chat still works for this view
    }
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages, pending]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (message.length < CHATBOT_LIMITS.messageMin || pending) return;

      const history = buildRequestHistory(messages);
      const userMessage: UiMessage = { id: newId(), role: "user", content: message };
      setMessages((prev) => [...prev, userMessage]);
      setInput("");
      setPending(true);
      capture("chatbot_message_sent", { length: message.length });

      let reply: UiMessage;
      try {
        const res = await fetch("/api/chatbot", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message, history }),
        });
        const body: unknown = await res.json().catch(() => null);
        const answer = res.ok ? toAssistantMessage(body, newId()) : null;
        if (answer) {
          reply = answer;
        } else {
          const limited =
            res.status === 429 && body && typeof body === "object" && "answer" in body
              ? String((body as { answer: unknown }).answer).slice(0, 500)
              : null;
          reply = { id: newId(), role: "assistant", content: limited ?? NETWORK_ERROR, local: true, suggestWhatsapp: true };
        }
      } catch {
        reply = { id: newId(), role: "assistant", content: NETWORK_ERROR, local: true, suggestWhatsapp: true };
      }

      setMessages((prev) => [...prev, reply]);
      setPending(false);
      inputRef.current?.focus();
    },
    [messages, pending]
  );

  const rate = useCallback(async (target: UiMessage, value: 1 | -1) => {
    if (!target.questionId || !target.feedbackToken) return;
    const previous = target.feedback ?? null;
    const apply = (feedback: 1 | -1 | null) =>
      setMessages((prev) => prev.map((m) => (m.id === target.id ? { ...m, feedback } : m)));

    apply(value);
    try {
      const res = await fetch("/api/chatbot/feedback", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ questionId: target.questionId, token: target.feedbackToken, value }),
      });
      if (!res.ok) apply(previous);
    } catch {
      apply(previous);
    }
  }, []);

  function reset() {
    setMessages([]);
    setInput("");
    inputRef.current?.focus();
  }

  const remaining = CHATBOT_LIMITS.messageMax - input.length;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="chatbot-title"
      className="fixed inset-x-3 bottom-3 top-20 z-50 flex flex-col overflow-hidden rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-900)] shadow-2xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:top-auto sm:h-[70vh] sm:max-h-[40rem] sm:w-full sm:max-w-sm"
    >
      <header className="flex items-center gap-3 border-b border-[var(--slate-800)] px-4 py-3">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brand-red)] to-blue-600 text-base"
        >
          💬
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="chatbot-title" className="font-display text-sm font-bold text-[var(--slate-200)]">
            Assistant Objectif 4C2
          </h2>
          <p className="text-[11px] text-[var(--slate-500)]">Réponses automatiques · en français</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={reset}
            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--slate-400)] hover:bg-[var(--slate-800)] hover:text-[var(--slate-200)]"
          >
            Nouvelle conversation
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'assistant"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-[var(--slate-400)] hover:bg-[var(--slate-800)] hover:text-[var(--slate-200)]"
        >
          ×
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite" aria-relevant="additions">
        <ChatMessageBubble message={{ id: "greeting", role: "assistant", content: GREETING }} whatsappUrl={WHATSAPP_URL} />

        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Questions suggérées">
            {CHATBOT_SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void send(q)}
                disabled={pending}
                className="rounded-full border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-1.5 text-xs text-[var(--slate-300)] transition-colors hover:border-blue-500/50 hover:text-[var(--slate-200)] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((m) => (
          <ChatMessageBubble
            key={m.id}
            message={m}
            whatsappUrl={WHATSAPP_URL}
            onFeedback={(msg, value) => void rate(msg, value)}
            onNavigate={onClose}
          />
        ))}

        {pending && (
          <div className="flex items-center gap-1.5 px-1" role="status" aria-label="L'assistant écrit…">
            <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--slate-500)] [animation-delay:-0.3s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--slate-500)] [animation-delay:-0.15s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--slate-500)]" />
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      <form
        className="border-t border-[var(--slate-800)] px-3 pb-3 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor="chatbot-input" className="sr-only">
            Votre question
          </label>
          <textarea
            id="chatbot-input"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, CHATBOT_LIMITS.messageMax))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            maxLength={CHATBOT_LIMITS.messageMax}
            placeholder="Écrivez votre question…"
            className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-[var(--slate-700)] bg-[var(--slate-950)] px-3 py-2 text-sm text-[var(--slate-200)] placeholder-[var(--slate-500)] focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={pending || input.trim().length < CHATBOT_LIMITS.messageMin}
            aria-label="Envoyer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? <Spinner size="sm" /> : <span aria-hidden="true">➤</span>}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--slate-500)]">
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent-emerald-text)] hover:underline"
          >
            Parler à un conseiller
          </a>
          {remaining <= 50 ? (
            <span className="tabular-nums">{remaining} caractères restants</span>
          ) : (
            <span>Réponses générées par IA, à vérifier.</span>
          )}
        </div>
      </form>
    </section>
  );
}
