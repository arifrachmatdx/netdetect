"use client";

import Link from "next/link";
import { ArrowLeft, Home, Radio, RefreshCw } from "lucide-react";
import { ParticleBackground } from "@/components/ParticleBackground";

type Props = {
  /** Decorative status mark, e.g. 404 / 500 — never treated as a stack dump. */
  code?: string | number;
  title: string;
  description: string;
  hint?: string;
  primaryLabel?: string;
  primaryHref?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  secondaryHref?: string;
  onSecondary?: () => void;
};

export function AppErrorView({
  code,
  title,
  description,
  hint,
  primaryLabel = "Ke beranda",
  primaryHref = "/routers",
  onPrimary,
  secondaryLabel,
  secondaryHref,
  onSecondary,
}: Props) {
  const primary = onPrimary ? (
    <button type="button" className="btn-primary w-full sm:w-auto" onClick={onPrimary}>
      <RefreshCw className="h-4 w-4" />
      {primaryLabel}
    </button>
  ) : (
    <Link href={primaryHref} className="btn-primary w-full sm:w-auto">
      <Home className="h-4 w-4" />
      {primaryLabel}
    </Link>
  );

  const secondary =
    onSecondary || secondaryHref ? (
      onSecondary ? (
        <button type="button" className="btn-soft w-full sm:w-auto" onClick={onSecondary}>
          <ArrowLeft className="h-4 w-4" />
          {secondaryLabel || "Kembali"}
        </button>
      ) : (
        <Link href={secondaryHref!} className="btn-soft w-full sm:w-auto">
          <ArrowLeft className="h-4 w-4" />
          {secondaryLabel || "Kembali"}
        </Link>
      )
    ) : null;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-3 py-10 sm:px-4">
      <ParticleBackground />

      <div className="relative z-10 w-full max-w-lg animate-fade-up text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/30 to-indigo-500/30 ring-1 ring-white/10">
          <Radio className="h-7 w-7 text-emerald-300" />
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-400/90">NetDetect</p>

        {code != null ? (
          <p className="error-hero-code mono mt-4 select-none" aria-hidden>
            {code}
          </p>
        ) : null}

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-400">{description}</p>
        {hint ? <p className="mx-auto mt-2 max-w-md text-xs text-slate-500">{hint}</p> : null}

        <div className="mt-8 flex flex-col-reverse items-stretch justify-center gap-2 sm:flex-row sm:items-center">
          {secondary}
          {primary}
        </div>
      </div>
    </main>
  );
}
