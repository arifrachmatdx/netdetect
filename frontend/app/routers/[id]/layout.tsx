"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Ban,
  Globe,
  LayoutDashboard,
  Menu,
  Radio,
  Settings,
  Smartphone,
  X,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { StatusPulse } from "@/components/StatusPulse";
import { TechBackground } from "@/components/TechBackground";
import { api, getToken, RouterItem, setToken } from "@/lib/api";

const NAV = [
  { href: "", label: "Ringkasan", icon: LayoutDashboard },
  { href: "/devices", label: "Perangkat", icon: Smartphone },
  { href: "/block", label: "Blokir Domain", icon: Ban },
  { href: "/dns", label: "Log Domain", icon: Globe },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export default function RouterLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const id = String(params.id);
  const base = `/routers/${id}`;
  const [item, setItem] = useState<RouterItem | null>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setReady(true);
    api<RouterItem>(`/api/routers/${id}`)
      .then(setItem)
      .catch(() => {
        setToken(null);
        router.replace("/login");
      });
  }, [id, router]);

  if (!ready) {
    return <LoadingScreen />;
  }

  return (
    <div className="relative min-h-screen bg-[#05080f] lg:grid lg:grid-cols-[250px_1fr]">
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex h-screen w-[min(280px,88vw)] flex-col border-r border-white/5 bg-[var(--sidebar)] p-4 transition duration-300 lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 lg:self-start ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="border-b border-white/5 pb-4">
          <div className="flex items-center justify-between gap-2">
            <Link href="/routers" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400/25 to-indigo-500/25 ring-1 ring-white/10">
                <Radio className="h-5 w-5 text-emerald-300" />
              </span>
              <span className="text-lg font-bold tracking-tight text-white">NetDetect</span>
            </Link>
            <button
              type="button"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 lg:hidden"
              onClick={() => setOpen(false)}
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-4 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-slate-100">{item?.name || "…"}</p>
              <StatusPulse />
            </div>
            <p className="mono mt-1 truncate text-[11px] text-slate-500">
              {item ? `${item.host}:${item.api_port}` : ""}
            </p>
          </div>
        </div>

        <nav className="mt-3 flex flex-1 flex-col gap-0.5 overflow-y-auto py-1">
          {NAV.map((n) => {
            const href = `${base}${n.href}`;
            const active = n.href === "" ? pathname === base : pathname.startsWith(href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href || "home"}
                href={href}
                onClick={() => setOpen(false)}
                className={`nav-item ${active ? "nav-item-active" : ""}`}
              >
                <span className="nav-item__icon" aria-hidden>
                  <Icon />
                </span>
                {n.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/routers"
          className="mt-2 rounded-xl border border-white/10 px-3 py-2.5 text-center text-sm font-medium text-slate-300 transition hover:translate-x-0.5 hover:border-emerald-500/30 hover:bg-white/5 hover:text-white"
        >
          Semua router
        </Link>
      </aside>

      {open && (
        <button
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Tutup menu"
        />
      )}

      <div className="relative min-h-screen min-w-0">
        <TechBackground />
        <header className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-white/5 bg-[#05080f]/72 px-3 py-3 backdrop-blur-xl sm:gap-3 sm:px-4">
          <button
            type="button"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold text-slate-100 sm:text-lg">
              {item?.name || "Dashboard"}
            </h1>
          </div>
          <StatusPulse label="Live" className="shrink-0" />
        </header>
        <div className="relative z-10 px-3 py-4 sm:p-5 md:p-6">{children}</div>
      </div>
    </div>
  );
}
