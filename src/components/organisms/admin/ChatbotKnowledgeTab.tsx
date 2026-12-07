"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader, Spinner } from "@/components/atoms/Loader";
import { ChatbotDocumentForm } from "@/components/molecules/admin/ChatbotDocumentForm";
import { SOURCE_LABELS, type ChatbotDocumentRow } from "@/lib/chatbot/admin";
import { CHATBOT_DOCUMENT_SOURCES, type ChatbotDocumentSource } from "@/lib/chatbot/schemas";

interface SyncSummary {
  created: number;
  updated: number;
  deleted: number;
  unchanged: number;
  total: number;
}

async function readError(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  return `Erreur ${res.status}`;
}

export function ChatbotKnowledgeTab() {
  const [docs, setDocs] = useState<ChatbotDocumentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<ChatbotDocumentSource | "all">("all");
  const [syncing, setSyncing] = useState(false);
  const [syncSummary, setSyncSummary] = useState<SyncSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/chatbot/documents");
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      const json = (await res.json()) as { data: ChatbotDocumentRow[] };
      setDocs(json.data);
    } catch {
      setError("Erreur réseau.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    setError(null);
    setSyncSummary(null);
    try {
      const res = await fetch("/api/admin/chatbot/sync", { method: "POST" });
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      setSyncSummary((await res.json()) as SyncSummary);
      await load();
    } catch {
      setError("Erreur réseau.");
    } finally {
      setSyncing(false);
    }
  }

  async function create(value: { title: string; content: string }): Promise<string | null> {
    const res = await fetch("/api/admin/chatbot/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(value),
    });
    if (!res.ok) return readError(res);
    setCreating(false);
    await load();
    return null;
  }

  async function patch(id: string, body: Record<string, unknown>): Promise<string | null> {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/chatbot/documents/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return readError(res);
      await load();
      return null;
    } finally {
      setBusyId(null);
    }
  }

  async function remove(doc: ChatbotDocumentRow) {
    if (!window.confirm(`Supprimer « ${doc.title} » ?`)) return;
    setBusyId(doc.id);
    try {
      const res = await fetch(`/api/admin/chatbot/documents/${doc.id}`, { method: "DELETE" });
      if (!res.ok) setError(await readError(res));
      else await load();
    } finally {
      setBusyId(null);
    }
  }

  const counts = useMemo(() => {
    const c: Partial<Record<ChatbotDocumentSource, number>> = {};
    for (const d of docs ?? []) c[d.source] = (c[d.source] ?? 0) + 1;
    return c;
  }, [docs]);

  const visible = (docs ?? []).filter((d) => source === "all" || d.source === source);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3 rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4">
        <div className="min-w-0 flex-1 text-sm text-[var(--slate-400)]">
          <p>
            La base est générée depuis le site (FAQ, forfaits, coaching, guides d&apos;examen, inscription…).
            Après une modification de ces contenus, cliquez sur <strong>Synchroniser la base</strong> : seuls les
            passages modifiés sont recalculés.
          </p>
          {syncSummary && (
            <p className="mt-2 text-xs text-[var(--accent-emerald-text)]">
              Synchronisé : {syncSummary.created} ajouté(s), {syncSummary.updated} mis à jour, {syncSummary.deleted}{" "}
              supprimé(s), {syncSummary.unchanged} inchangé(s) — {syncSummary.total} passages générés.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void sync()}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-red)] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
          >
            {syncing && <Spinner size="xs" />}
            {syncing ? "Synchronisation…" : "Synchroniser la base"}
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setEditingId(null);
            }}
            className="rounded-lg border border-[var(--slate-700)] px-4 py-2 text-xs font-semibold text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
          >
            + Ajouter une information
          </button>
        </div>
      </div>

      {creating && (
        <ChatbotDocumentForm submitLabel="Ajouter" onSubmit={create} onCancel={() => setCreating(false)} />
      )}

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Source des documents">
        {(["all", ...CHATBOT_DOCUMENT_SOURCES] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={source === s}
            onClick={() => setSource(s)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              source === s
                ? "border-[var(--brand-red)]/40 bg-[var(--brand-red)]/10 text-[var(--accent-red-text)]"
                : "border-[var(--slate-700)] text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
            }`}
          >
            {s === "all" ? "Tous" : SOURCE_LABELS[s]}
            <span className="rounded-full bg-[var(--slate-800)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--slate-400)]">
              {s === "all" ? (docs?.length ?? 0) : (counts[s] ?? 0)}
            </span>
          </button>
        ))}
      </div>

      {docs === null && !error ? (
        <Loader variant="inline" label="Chargement de la base…" />
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] px-5 py-10 text-center text-sm text-[var(--slate-500)]">
          {docs && docs.length === 0
            ? "La base est vide : cliquez sur « Synchroniser la base » pour la créer."
            : "Aucun document dans cette catégorie."}
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((doc) => {
            const generated = doc.seed_key !== null;
            return (
              <li
                key={doc.id}
                className={`rounded-xl border border-[var(--slate-700)] bg-[var(--slate-900)] p-4 ${
                  doc.is_active ? "" : "opacity-60"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[var(--slate-800)] px-2 py-0.5 text-[11px] font-medium text-[var(--slate-300)]">
                    {SOURCE_LABELS[doc.source]}
                  </span>
                  {!doc.is_active && (
                    <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-amber-text)]">
                      Désactivé
                    </span>
                  )}
                  {generated && <span className="text-[11px] text-[var(--slate-500)]">généré automatiquement</span>}
                  <button
                    type="button"
                    onClick={() => setOpenId(openId === doc.id ? null : doc.id)}
                    aria-expanded={openId === doc.id}
                    className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-[var(--slate-200)] hover:underline"
                  >
                    {doc.title}
                  </button>
                  <div className="flex gap-1.5">
                    {busyId === doc.id && <Spinner size="xs" />}
                    <button
                      type="button"
                      disabled={busyId === doc.id}
                      onClick={() =>
                        void patch(doc.id, { isActive: !doc.is_active }).then((e) => e && setError(e))
                      }
                      className="rounded-lg border border-[var(--slate-700)] px-2.5 py-1 text-[11px] font-semibold text-[var(--slate-300)] hover:bg-[var(--slate-800)] disabled:opacity-50"
                    >
                      {doc.is_active ? "Désactiver" : "Activer"}
                    </button>
                    {!generated && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(editingId === doc.id ? null : doc.id);
                            setCreating(false);
                          }}
                          className="rounded-lg border border-[var(--slate-700)] px-2.5 py-1 text-[11px] font-semibold text-[var(--slate-300)] hover:bg-[var(--slate-800)]"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => void remove(doc)}
                          className="rounded-lg border border-red-500/30 px-2.5 py-1 text-[11px] font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                        >
                          Supprimer
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {openId === doc.id && editingId !== doc.id && (
                  <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--slate-400)]">
                    {doc.content}
                  </p>
                )}
                {editingId === doc.id && (
                  <div className="mt-3">
                    <ChatbotDocumentForm
                      initial={{ title: doc.title, content: doc.content }}
                      submitLabel="Enregistrer"
                      onSubmit={async (value) => {
                        const err = await patch(doc.id, value);
                        if (!err) setEditingId(null);
                        return err;
                      }}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
