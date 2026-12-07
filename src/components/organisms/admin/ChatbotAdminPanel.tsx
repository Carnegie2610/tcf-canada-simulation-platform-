"use client";

import { useCallback, useState } from "react";
import { ChatbotKnowledgeTab } from "@/components/organisms/admin/ChatbotKnowledgeTab";
import { ChatbotQuestionsTab } from "@/components/organisms/admin/ChatbotQuestionsTab";
import type { ChatbotStatsView } from "@/lib/chatbot/admin";

type Tab = "questions" | "knowledge";

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--slate-500)]">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--slate-200)]">{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--slate-500)]">{hint}</p>
    </div>
  );
}

export function ChatbotAdminPanel() {
  const [tab, setTab] = useState<Tab>("questions");
  const [stats, setStats] = useState<ChatbotStatsView | null>(null);
  const handleStats = useCallback((s: ChatbotStatsView) => setStats(s), []);

  const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v} %`);

  return (
    <div className="w-full max-w-6xl px-4 py-8 md:px-8">
      <h1 className="font-display text-2xl font-bold text-[var(--brand-white)]">Assistant (chatbot)</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--slate-400)]">
        L&apos;assistant répond aux visiteurs et aux étudiants à partir de la base de connaissances ci-dessous
        (OpenAI, en français). Consultez les questions sans réponse pour savoir quoi ajouter.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Questions (7 jours)" value={stats ? String(stats.total) : "—"} hint="posées à l'assistant" />
        <StatCard label="Répondues" value={pct(stats?.answeredRate)} hint="réponse trouvée dans la base" />
        <StatCard
          label="Satisfaction"
          value={pct(stats?.positiveRate)}
          hint={stats ? `de 👍 sur ${stats.rated} réponse(s) notée(s)` : "réponses notées 👍"}
        />
      </div>

      <div className="mt-6 flex gap-1 border-b border-[var(--slate-800)]" role="tablist" aria-label="Sections">
        {(
          [
            ["questions", "Questions"],
            ["knowledge", "Base de connaissances"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
              tab === key
                ? "border-[var(--brand-red)] text-[var(--slate-200)]"
                : "border-transparent text-[var(--slate-500)] hover:text-[var(--slate-300)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "questions" ? <ChatbotQuestionsTab onStats={handleStats} /> : <ChatbotKnowledgeTab />}
      </div>
    </div>
  );
}
