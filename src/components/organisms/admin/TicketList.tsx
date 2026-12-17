"use client";

import { useState } from "react";
import { APP_TIME_ZONE } from "@/lib/dates";

export interface AdminTicketMessage {
  id: string;
  sender_role: "student" | "admin";
  body: string;
  created_at: string;
}

export interface AdminTicket {
  id: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  created_at: string;
  student_name: string;
  student_email: string;
  category_label: string | null;
  messages: AdminTicketMessage[];
}

interface TicketListProps {
  tickets: AdminTicket[];
}

const STATUS_LABEL: Record<AdminTicket["status"], string> = {
  open: "Ouvert",
  in_progress: "En cours",
  resolved: "Résolu",
};

const STATUS_CLASS: Record<AdminTicket["status"], string> = {
  open: "bg-red-950 text-red-400 border-red-900/50",
  in_progress: "bg-amber-950 text-amber-400 border-amber-900/50",
  resolved: "bg-emerald-950 text-emerald-400 border-emerald-900/50",
};

const STATUS_OPTIONS: AdminTicket["status"][] = ["open", "in_progress", "resolved"];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    timeZone: APP_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function TicketCard({
  ticket,
  onStatusChange,
}: {
  ticket: AdminTicket;
  onStatusChange: (id: string, status: AdminTicket["status"]) => void;
}) {
  const [updating, setUpdating] = useState(false);
  const [status, setStatus] = useState(ticket.status);
  const [messages, setMessages] = useState(ticket.messages);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  async function handleStatusChange(next: AdminTicket["status"]) {
    if (next === status || updating) return;
    setUpdating(true);
    const previous = status;
    setStatus(next);
    try {
      const res = await fetch(`/api/admin/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error();
      onStatusChange(ticket.id, next);
    } catch {
      setStatus(previous);
    } finally {
      setUpdating(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/tickets/${ticket.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: reply.trim() }),
      });
      const json = (await res.json()) as { data?: AdminTicketMessage; error?: string };
      if (!res.ok || !json.data) return;
      setMessages((prev) => [...prev, json.data!]);
      setReply("");
      if (status === "open") {
        setStatus("in_progress");
        onStatusChange(ticket.id, "in_progress");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--brand-white)]">{ticket.subject}</h3>
            {ticket.category_label && (
              <span className="rounded-full border border-[var(--slate-700)] bg-[var(--slate-800)] px-2 py-0.5 text-[10px] text-[var(--slate-400)]">
                {ticket.category_label}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--slate-500)]">
            {ticket.student_name} — {ticket.student_email}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${STATUS_CLASS[status]}`}
        >
          {STATUS_LABEL[status]}
        </span>
      </div>

      {/* Thread: original message + replies */}
      <div className="space-y-2 rounded-lg border border-[var(--slate-800)] bg-[var(--slate-950)]/40 p-3">
        <div className="rounded-lg bg-[var(--slate-800)]/60 p-3">
          <div className="flex items-center justify-between text-[10px] text-[var(--slate-500)]">
            <span className="font-semibold text-[var(--slate-300)]">{ticket.student_name}</span>
            <span>{formatDate(ticket.created_at)}</span>
          </div>
          <p className="mt-1 text-sm text-[var(--slate-300)] leading-relaxed whitespace-pre-wrap">
            {ticket.message}
          </p>
        </div>
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg p-3 ${
              m.sender_role === "admin" ? "bg-blue-950/40 ml-4" : "bg-[var(--slate-800)]/60 mr-4"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] text-[var(--slate-500)]">
              <span className="font-semibold text-[var(--slate-300)]">
                {m.sender_role === "admin" ? "Admin" : ticket.student_name}
              </span>
              <span>{formatDate(m.created_at)}</span>
            </div>
            <p className="mt-1 text-sm text-[var(--slate-300)] leading-relaxed whitespace-pre-wrap">
              {m.body}
            </p>
          </div>
        ))}
      </div>

      {/* Reply box */}
      <form onSubmit={handleSendReply} className="flex gap-2">
        <input
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Répondre à l'étudiant..."
          className="flex-1 rounded-lg border border-[var(--slate-700)] bg-[var(--slate-800)] px-3 py-2 text-sm text-[var(--brand-white)] placeholder:text-[var(--slate-500)] focus:border-[var(--blue-500)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !reply.trim()}
          className="rounded-lg bg-[var(--blue-600)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--blue-500)] transition-colors disabled:opacity-50"
        >
          {sending ? "Envoi..." : "Répondre"}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--slate-800)] pt-3">
        <span className="text-xs text-[var(--slate-500)]">Ticket créé le {formatDate(ticket.created_at)}</span>
        <div className="flex gap-2">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt}
              disabled={updating || opt === status}
              onClick={() => handleStatusChange(opt)}
              className="rounded-lg border border-[var(--slate-700)] px-3 py-1.5 text-xs font-medium text-[var(--slate-300)] transition-colors hover:bg-[var(--slate-800)] hover:text-[var(--brand-white)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {STATUS_LABEL[opt]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TicketList({ tickets }: TicketListProps) {
  const [localTickets, setLocalTickets] = useState(tickets);

  function handleStatusChange(id: string, status: AdminTicket["status"]) {
    setLocalTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  if (localTickets.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)]">
        <p className="text-sm text-[var(--slate-500)]">Aucun message reçu pour le moment.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {localTickets.map((ticket) => (
        <TicketCard key={ticket.id} ticket={ticket} onStatusChange={handleStatusChange} />
      ))}
    </div>
  );
}
