import {
  SUGGESTION_STATUS_LABEL,
  SUGGESTION_STATUS_LABEL_STUDENT,
  type SuggestionStatus,
} from "@/lib/suggestions";

const statusStyles: Record<SuggestionStatus, { pill: string; dot: string }> = {
  new: { pill: "border-blue-500/30 bg-blue-500/10 text-[var(--accent-blue-text)]", dot: "bg-blue-500" },
  reviewed: {
    pill: "border-[var(--slate-600)] bg-[var(--slate-800)] text-[var(--slate-300)]",
    dot: "bg-[var(--slate-400)]",
  },
  planned: {
    pill: "border-amber-500/30 bg-amber-500/10 text-[var(--accent-amber-text)]",
    dot: "bg-amber-500",
  },
  done: {
    pill: "border-emerald-500/30 bg-emerald-500/10 text-[var(--accent-emerald-text)]",
    dot: "bg-emerald-500",
  },
  declined: {
    pill: "border-[var(--slate-700)] bg-[var(--slate-900)] text-[var(--slate-500)]",
    dot: "bg-[var(--slate-600)]",
  },
};

interface SuggestionStatusBadgeProps {
  status: SuggestionStatus;
  /** Student-facing wording ("Envoyée", "Lue par l'équipe"…) instead of admin labels. */
  audience?: "admin" | "student";
}

export function SuggestionStatusBadge({ status, audience = "admin" }: SuggestionStatusBadgeProps) {
  const style = statusStyles[status];
  const label = audience === "student" ? SUGGESTION_STATUS_LABEL_STUDENT[status] : SUGGESTION_STATUS_LABEL[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
