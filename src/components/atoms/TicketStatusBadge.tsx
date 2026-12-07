import { TICKET_STATUS_LABEL, type TicketStatus } from "@/lib/logging/errorTickets";

const statusStyles: Record<TicketStatus, { pill: string; dot: string }> = {
  open: { pill: "border-red-500/30 bg-red-500/10 text-[var(--accent-red-text)]", dot: "bg-red-500" },
  in_progress: {
    pill: "border-amber-500/30 bg-amber-500/10 text-[var(--accent-amber-text)]",
    dot: "bg-amber-500",
  },
  resolved: {
    pill: "border-emerald-500/30 bg-emerald-500/10 text-[var(--accent-emerald-text)]",
    dot: "bg-emerald-500",
  },
  ignored: {
    pill: "border-[var(--slate-700)] bg-[var(--slate-800)] text-[var(--slate-400)]",
    dot: "bg-[var(--slate-500)]",
  },
};

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const style = statusStyles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {TICKET_STATUS_LABEL[status]}
    </span>
  );
}
