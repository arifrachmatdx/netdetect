"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, LogOut, Plus, Router as RouterIcon, Server, Users } from "lucide-react";
import { GreetingBar } from "@/components/GreetingBar";
import { LoadingScreen } from "@/components/LoadingScreen";
import { ParticleBackground } from "@/components/ParticleBackground";
import { StatusPulse } from "@/components/StatusPulse";
import { useConfirm } from "@/hooks/useConfirm";
import { api, canManageAccounts, getToken, RouterItem, setToken, User, userFacingError } from "@/lib/api";

export default function RoutersPage() {
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<RouterItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    (async () => {
      try {
        const me = await api<User>("/api/auth/me");
        setUser(me);
        const list = await api<RouterItem[]>("/api/routers");
        setItems(list);
      } catch (err: unknown) {
        const msg = userFacingError(err, "Gagal memuat daftar router.");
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

  async function logout() {
    const ok = await confirm({
      title: "Keluar dari akun?",
      description: "Anda akan keluar dari NetDetect.",
      confirmLabel: "Keluar",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    setToken(null);
    router.push("/login");
  }

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <ParticleBackground />
      {confirmDialog}

      <div className="relative z-10 mx-auto max-w-5xl px-3 py-6 sm:px-4 sm:py-10">
        <div className="mb-8">
          <GreetingBar
            user={user}
            actions={
              <>
                {canManageAccounts(user) ? (
                  <Link href="/users" className="btn-soft">
                    <Users className="h-4 w-4 shrink-0" />
                    <span className="truncate">Akun</span>
                  </Link>
                ) : null}
                <Link href="/routers/new" className="btn-primary">
                  <Plus className="h-4 w-4 shrink-0" />
                  <span className="truncate">Tambah</span>
                </Link>
                <button type="button" className="btn-soft" onClick={logout}>
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span className="truncate">Logout</span>
                </button>
              </>
            }
          />
        </div>

        {error && <p className="alert-error mb-4 animate-fade-up">{error}</p>}

        {items.length === 0 ? (
          <div className="card animate-fade-up relative overflow-hidden p-6 text-center sm:p-10">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_55%)]" />
            <Server className="relative mx-auto h-10 w-10 text-slate-500" />
            <h2 className="relative mt-4 text-lg font-semibold text-slate-100">Belum ada router</h2>
            <p className="relative mt-1 text-sm text-slate-500">
              Hubungkan MikroTik pertama Anda untuk mulai monitoring.
            </p>
            <Link href="/routers/new" className="btn-primary relative mt-6 inline-flex w-full sm:w-auto">
              <Plus className="h-4 w-4" />
              Tambah router
            </Link>
          </div>
        ) : (
          <div className="stagger grid gap-4 sm:grid-cols-2">
            {items.map((r) => (
              <Link
                key={r.id}
                href={`/routers/${r.id}`}
                className="card card-hover router-card animate-fade-up group block p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/25 to-indigo-500/20 ring-1 ring-white/10 transition group-hover:shadow-[0_0_24px_rgba(16,185,129,0.25)] sm:h-12 sm:w-12">
                      <RouterIcon className="h-5 w-5 text-emerald-300" />
                      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] ring-2 ring-[#0b1220]" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold tracking-tight text-slate-50 sm:text-lg">
                        {r.name}
                      </h2>
                      <p className="mono mt-1 max-w-full truncate rounded-lg bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-400 ring-1 ring-white/5">
                        {r.host}:{r.api_port}
                      </p>
                    </div>
                  </div>
                  <StatusPulse label="Online" className="shrink-0" />
                </div>

                <div className="mt-5 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
                  <div className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">API user</p>
                    <p className="mono mt-0.5 truncate text-xs text-slate-300">{r.username}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Port</p>
                    <p className="mono mt-0.5 text-xs text-slate-300">{r.api_port}</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/5 pt-3.5 text-xs">
                  <span className="min-w-0 truncate text-slate-500">MikroTik · siap dikelola</span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-400/95 transition-transform duration-300 ease-out group-hover:translate-x-1">
                    Buka
                    <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
