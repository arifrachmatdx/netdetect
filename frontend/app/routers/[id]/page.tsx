"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Ban, Globe, Smartphone, Wifi } from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { StatusPulse } from "@/components/StatusPulse";
import { api, userFacingError } from "@/lib/api";

export default function OverviewPage() {
  const { id } = useParams();
  const [stats, setStats] = useState({ leases: "—", dns: "—", blocked: "—", hotspot: "—" });
  const [diag, setDiag] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const rid = String(id);
    const safe = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
      try {
        return await fn();
      } catch (err: unknown) {
        setError(userFacingError(err, "Gagal memuat ringkasan."));
        return null;
      }
    };
    (async () => {
      setLoading(true);
      setError("");
      const [leases, dns, blocked, hotspot, test] = await Promise.all([
        safe(() => api<any>(`/api/routers/${rid}/leases`)),
        safe(() => api<any>(`/api/routers/${rid}/dns-cache?limit=40`)),
        safe(() => api<any>(`/api/routers/${rid}/blocked`)),
        safe(() => api<any>(`/api/routers/${rid}/hotspot`)),
        safe(() => api<any>(`/api/routers/${rid}/test-connection`, { method: "POST" })),
      ]);
      setStats({
        leases: leases ? String((leases.leases || []).filter((l: any) => l.active).length) : "—",
        dns: dns ? String(dns.count ?? "—") : "—",
        blocked: blocked ? String(blocked.count ?? "—") : "—",
        hotspot: hotspot ? String(hotspot.active_count ?? "—") : "—",
      });
      if (test?.diagnostics) setDiag(test.diagnostics);
      setLoading(false);
    })();
  }, [id]);

  const cards = [
    { label: "Perangkat aktif", value: stats.leases, icon: Smartphone, tone: "from-emerald-500/20 to-emerald-500/5", href: `/routers/${id}/devices` },
    { label: "Domain terpantau", value: stats.dns, icon: Globe, tone: "from-indigo-500/20 to-indigo-500/5", href: `/routers/${id}/dns` },
    { label: "Domain diblokir", value: stats.blocked, icon: Ban, tone: "from-violet-500/20 to-violet-500/5", href: `/routers/${id}/block` },
    { label: "Hotspot login", value: stats.hotspot, icon: Wifi, tone: "from-cyan-500/20 to-cyan-500/5", href: `/routers/${id}/devices` },
  ];

  if (loading) {
    return <LoadingScreen fullScreen={false} className="min-h-[55vh] rounded-2xl" />;
  }

  return (
    <div className="space-y-5">
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <h2 className="page-title">Ringkasan</h2>
        {diag && <StatusPulse ok={!!diag.ok} label={diag.ok ? "Terhubung" : "Ada masalah"} />}
      </div>

      {error && (
        <div className="alert-error animate-fade-up">
          <p className="font-semibold">Tidak bisa terhubung ke router</p>
          <p className="mt-1">{error}</p>
          <Link href={`/routers/${id}/settings`} className="mt-2 inline-block font-semibold text-emerald-300 underline">
            Perbaiki di Pengaturan
          </Link>
        </div>
      )}

      <div className="stagger grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              className={`card card-hover animate-fade-up overflow-hidden p-3.5 sm:p-4 bg-gradient-to-br ${c.tone}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium leading-snug text-slate-400">{c.label}</p>
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              </div>
              <p className="mono mt-3 text-2xl font-bold text-slate-50 sm:text-3xl">{c.value}</p>
            </Link>
          );
        })}
      </div>

      {diag && (
        <div className="card animate-fade-up p-4 sm:p-5 [animation-delay:0.2s]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <h3 className="font-semibold text-slate-100">Status koneksi</h3>
            </div>
            <span
              className={`badge ${
                diag.ok
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {diag.ok ? "Healthy" : "Warning"}
            </span>
          </div>
          <p className="mono mt-1 text-xs text-slate-500 sm:text-sm">
            {diag.identity} · RouterOS {diag.version}
          </p>
          <ul className="mt-4 space-y-2">
            {(diag.checks || []).slice(0, 6).map((c: any, i: number) => (
              <li
                key={i}
                className="flex items-start gap-2 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5 text-sm"
              >
                <span className={c.ok ? "text-emerald-400" : "text-amber-400"}>{c.ok ? "✓" : "!"}</span>
                <div className="min-w-0">
                  <p className="font-medium text-slate-200">{c.label}</p>
                  <p className="text-slate-500">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
