"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { UserManagementTable } from "@/components/organisms/admin/UserManagementTable";
import { UserForm } from "@/components/molecules/admin/UserForm";
import { PaginationBar } from "@/components/atoms/PaginationBar";
import { Loader, Spinner } from "@/components/atoms/Loader";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AdminProfile, AdminUserListResponse } from "@/lib/admin/types";

const PAGE_SIZE = 20;

const selectCls =
  "rounded-lg border border-[var(--slate-700)] bg-[var(--slate-800)] px-3 py-2 text-sm text-[var(--brand-white)] focus:border-[var(--blue-500)] focus:outline-none";

export default function UsersPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminUserListResponse | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: string; role: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Typing fast fires several requests; only the latest one may update the table,
  // otherwise a slow earlier response could overwrite newer results.
  const latestRequestRef = useRef(0);

  async function fetchUsers(
    q?: string,
    p = page,
    st: string = status,
    rl: string = roleFilter
  ) {
    const requestId = ++latestRequestRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(p) });
      if (q) params.set("search", q);
      if (st) params.set("status", st);
      if (rl) params.set("role", rl);
      const res = await fetch(`/api/admin/users?${params}`);
      if (!res.ok) throw new Error(`users_fetch_failed:${res.status}`);
      const json = (await res.json()) as { data?: AdminUserListResponse };
      if (!json.data) throw new Error("users_fetch_empty");
      if (requestId === latestRequestRef.current) setData(json.data);
    } catch {
      if (requestId === latestRequestRef.current) {
        setLoadError("Impossible de charger les utilisateurs. Vérifiez votre connexion puis réessayez.");
      }
    } finally {
      if (requestId === latestRequestRef.current) setIsLoading(false);
    }
  }

  async function fetchCurrentUser() {
    const supabase = createSupabaseBrowserClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .single();
    if (profile) {
      setCurrentUser({ id: profile.id as string, role: profile.role as string });
    }
  }

  const isFirstRender = useRef(true);

  useEffect(() => {
    void fetchUsers();
    void fetchCurrentUser();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live search — refetch automatically shortly after the user stops typing.
  // Skips the initial mount so the first page load isn't delayed by the debounce.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const id = setTimeout(() => {
      setPage(1);
      void fetchUsers(search || undefined, 1);
    }, 300);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function handleStatusChange(next: string) {
    setStatus(next);
    setPage(1);
    void fetchUsers(search || undefined, 1, next, roleFilter);
  }

  function handleRoleChange(next: string) {
    setRoleFilter(next);
    setPage(1);
    void fetchUsers(search || undefined, 1, status, next);
  }

  function resetFilters() {
    setSearch("");
    setStatus("");
    setRoleFilter("");
    setPage(1);
    void fetchUsers(undefined, 1, "", "");
  }

  const hasFilters = search !== "" || status !== "" || roleFilter !== "";

  function handlePageChange(p: number) {
    setPage(p);
    void fetchUsers(search || undefined, p);
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--brand-white)]">Utilisateurs</h1>
          <p className="mt-1 text-sm text-[var(--slate-400)]">
            Gestion des comptes étudiants et administrateurs
          </p>
        </div>
        {currentUser?.role === "super_admin" && (
          <button
            onClick={() => setShowCreate(true)}
            className="rounded-lg bg-[var(--blue-600)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--blue-500)] transition-colors"
          >
            + Créer un utilisateur
          </button>
        )}
      </div>

      {/* Search is debounced as you type; the dropdowns refetch immediately since
          there's nothing to wait for. All filtering happens server-side so the
          pagination and total count stay correct. */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher par nom ou e-mail..."
          className="w-72 rounded-lg border border-[var(--slate-700)] bg-[var(--slate-800)] px-3 py-2 text-sm text-[var(--brand-white)] placeholder:text-[var(--slate-500)] focus:border-[var(--blue-500)] focus:outline-none"
        />

        <select
          value={status}
          onChange={(e) => handleStatusChange(e.target.value)}
          className={selectCls}
        >
          <option value="">Tous les statuts</option>
          <option value="active">Actifs</option>
          <option value="expiring">Expire sous 7 jours</option>
          <option value="expired">Expirés</option>
          <option value="exhausted">Simulations épuisées</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => handleRoleChange(e.target.value)}
          className={selectCls}
        >
          <option value="">Tous les rôles</option>
          <option value="student">Étudiants</option>
          <option value="admin">Admins</option>
          <option value="super_admin">Super Admins</option>
        </select>

        {hasFilters && (
          <button
            onClick={resetFilters}
            className="rounded-lg border border-[var(--slate-700)] px-3 py-2 text-sm text-[var(--slate-400)] transition-colors hover:bg-[var(--slate-800)] hover:text-[var(--slate-200)]"
          >
            ✕ Réinitialiser
          </button>
        )}

        {data !== null && (
          <span className="flex items-center gap-2 text-sm text-[var(--slate-500)]">
            {isLoading && <Spinner size="xs" />}
            {data.total} résultat{data.total > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div className="mt-6">
        {loadError && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--accent-red-text)]">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void fetchUsers(search || undefined, page)}
              className="rounded-md border border-red-500/40 px-3 py-1 text-xs font-semibold hover:bg-red-500/10"
            >
              Réessayer
            </button>
          </div>
        )}
        {data === null ? (
          !loadError && <Loader variant="inline" label="Chargement des utilisateurs…" />
        ) : (
          <div className="relative" aria-busy={isLoading}>
            {isLoading && (
              <div className="absolute inset-0 z-10 flex items-start justify-center rounded-lg bg-[var(--slate-950)]/40 pt-16 backdrop-blur-[1px]">
                <Loader variant="inline" label="Mise à jour…" />
              </div>
            )}
            <UserManagementTable
              users={data.users}
              currentUserRole={(currentUser?.role ?? "admin") as AdminProfile["role"]}
              currentUserId={currentUser?.id ?? ""}
              onDeleted={() => fetchUsers(search || undefined, page)}
            />
            <PaginationBar
              total={data.total}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={handlePageChange}
            />
          </div>
        )}
      </div>

      {showCreate && (
        <UserForm
          mode="create"
          onSuccess={() => {
            setShowCreate(false);
            void fetchUsers(search || undefined, page);
            router.refresh();
          }}
          onCancel={() => setShowCreate(false)}
        />
      )}
    </div>
  );
}
