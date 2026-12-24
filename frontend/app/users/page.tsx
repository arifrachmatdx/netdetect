"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Shield, Trash2, Users } from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { PaginationBar } from "@/components/PaginationBar";
import { ParticleBackground } from "@/components/ParticleBackground";
import { TableFilters } from "@/components/TableFilters";
import { useConfirm } from "@/hooks/useConfirm";
import { usePagination } from "@/hooks/usePagination";
import {
  api,
  canManageAccounts,
  getToken,
  roleLabel,
  setToken,
  User,
  userFacingError,
} from "@/lib/api";

export default function UsersPage() {
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [me, setMe] = useState<User | null>(null);
  const [items, setItems] = useState<User[]>([]);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((u) => {
      if (roleFilter !== "all" && String(u.role || "user") !== roleFilter) return false;
      if (!needle) return true;
      const hay = `${u.full_name || ""} ${u.email} ${roleLabel(u.role)}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [items, q, roleFilter]);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    total,
    totalPages,
    pageItems,
    from,
    to,
  } = usePagination(filtered, 10, `${q}|${roleFilter}`);

  const roleOptions = useMemo(() => {
    const roles = new Set(items.map((u) => String(u.role || "user")));
    return [
      { value: "all", label: "Semua role" },
      ...[...roles]
        .sort()
        .map((r) => ({ value: r, label: roleLabel(r) })),
    ];
  }, [items]);

  async function load() {
    const profile = await api<User>("/api/auth/me");
    if (!canManageAccounts(profile)) {
      router.replace("/routers");
      return;
    }
    setMe(profile);
    setItems(await api<User[]>("/api/users"));
  }

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    (async () => {
      try {
        await load();
      } catch (err: unknown) {
        const msg = userFacingError(err, "Gagal memuat daftar akun.");
        setError(msg);
        if (/sesi|login|password|401|token/i.test(String((err as Error)?.message || msg))) {
          setToken(null);
          router.replace("/login");
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  async function removeUser(u: User) {
    const ok = await confirm({
      title: `Hapus akun ${u.email}?`,
      description: "Akun dan data router miliknya akan dihapus. Tindakan ini tidak bisa dibatalkan.",
      confirmLabel: "Hapus akun",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api(`/api/users/${u.id}`, { method: "DELETE" });
      setMsg(`Akun ${u.email} dihapus.`);
      await load();
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal menghapus akun."));
    }
  }

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <ParticleBackground />
      {confirmDialog}

      <div className="relative z-10 mx-auto max-w-5xl px-3 py-6 sm:px-4 sm:py-10">
        <Link
          href="/routers"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400 transition hover:gap-2.5 hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke router
        </Link>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 shrink-0 text-emerald-300" />
              <h1 className="page-title">
                {me?.role === "super_admin" ? "Kelola Admin & User" : "Kelola User"}
              </h1>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              {me?.role === "super_admin"
                ? "Super Admin dapat mengelola akun Admin dan User."
                : "Admin dapat mengelola akun User yang terdaftar."}
            </p>
          </div>
          <Link href="/users/new" className="btn-primary w-full shrink-0 sm:w-auto">
            <Plus className="h-4 w-4" />
            Tambah akun
          </Link>
        </div>

        {error && <p className="alert-error mt-4">{error}</p>}
        {msg && <p className="alert-ok mt-4">{msg}</p>}

        <>
            <div className="mt-6">
              <TableFilters
                search={q}
                onSearchChange={setQ}
                searchPlaceholder="Cari nama atau email akun"
                searchLabel="Cari akun"
                filters={[
                  {
                    key: "role",
                    icon: Shield,
                    value: roleFilter,
                    onChange: setRoleFilter,
                    options: roleOptions,
                    placeholder: "Semua role",
                  },
                ]}
              />
            </div>

            {/* Mobile cards */}
            <div className="mt-4 space-y-2 md:hidden">
              {pageItems.map((u) => (
                <div key={u.id} className="card space-y-3 p-4">
                  <div>
                    <p className="font-semibold text-slate-100">{u.full_name || "Tanpa nama"}</p>
                    <p className="mono mt-0.5 text-xs text-slate-500">{u.email}</p>
                    <span className="mt-2 inline-flex rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                      {roleLabel(u.role)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/users/${u.id}/edit`} className="btn-soft flex-1 !py-2 text-xs">
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn-danger flex-1 !py-2 text-xs"
                      onClick={() => removeUser(u)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
              {!filtered.length ? (
                <div className="card p-8 text-center text-sm text-slate-500">Tidak ada akun yang cocok</div>
              ) : null}
              <PaginationBar
                page={page}
                totalPages={totalPages}
                pageSize={pageSize}
                total={total}
                from={from}
                to={to}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>

            {/* Desktop table */}
            <div className="card table-wrap mt-4 hidden animate-fade-up md:block">
              <div className="overflow-x-auto">
                <table className="table-dark min-w-[640px]">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th className="w-40" />
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((u) => (
                      <tr key={u.id}>
                        <td className="font-medium text-slate-100">{u.full_name || "Tanpa nama"}</td>
                        <td className="mono text-slate-400">{u.email}</td>
                        <td>
                          <span className="inline-flex rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                            {roleLabel(u.role)}
                          </span>
                        </td>
                        <td>
                          <div className="flex justify-end gap-2">
                            <Link
                              href={`/users/${u.id}/edit`}
                              className="btn-soft !px-3 !py-1.5 text-xs"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Link>
                            <button
                              type="button"
                              className="btn-danger !px-3 !py-1.5 text-xs"
                              onClick={() => removeUser(u)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!filtered.length ? (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-slate-500">
                          Tidak ada akun yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-white/5 px-4 py-3">
                <PaginationBar
                  page={page}
                  totalPages={totalPages}
                  pageSize={pageSize}
                  total={total}
                  from={from}
                  to={to}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                />
              </div>
            </div>
          </>
      </div>
    </main>
  );
}
