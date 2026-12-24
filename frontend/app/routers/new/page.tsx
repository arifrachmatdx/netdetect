"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  KeyRound,
  Network,
  Plug,
  Save,
  Server,
  User,
} from "lucide-react";
import { IconField } from "@/components/IconField";
import { ParticleBackground } from "@/components/ParticleBackground";
import { api, userFacingError } from "@/lib/api";
import { validateFormEvent } from "@/lib/formValidation";

export default function NewRouterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    host: "",
    api_port: "8728",
    username: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const formError = validateFormEvent(e);
    if (formError) {
      setError(formError);
      return;
    }
    setLoading(true);
    setError("");
    const port = Number(form.api_port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setError("Port API harus angka antara 1–65535.");
      setLoading(false);
      return;
    }
    try {
      const created = await api<{ id: number }>("/api/routers", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          host: form.host.trim(),
          api_port: port,
          username: form.username.trim(),
          password: form.password,
        }),
      });
      router.push(`/routers/${created.id}`);
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal menambah router."));
    } finally {
      setLoading(false);
    }
  }

  function setField(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    if (error) setError("");
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <ParticleBackground />
      <div className="relative z-10 mx-auto max-w-lg px-3 py-6 sm:px-4 sm:py-10">
        <Link
          href="/routers"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400 transition hover:gap-2.5 hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>

        <div className="mt-6 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/25 to-indigo-500/20 ring-1 ring-white/10">
              <Server className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400/90">
                NetDetect
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
                Tambah router
              </h1>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-400">
            Hubungkan MikroTik lewat API agar bisa dipantau dan dikelola dari dashboard.
          </p>
        </div>

        <form
          noValidate
          onSubmit={onSubmit}
          className="glass-strong mt-6 animate-fade-up space-y-5 rounded-3xl p-5 sm:p-7 [animation-delay:0.08s]"
        >
          <section className="space-y-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                <Server className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-sm font-semibold text-slate-200">Identitas</h2>
            </div>
            <IconField
              icon={Server}
              label="Nama"
              required
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Masukkan nama tampilan router"
              autoComplete="off"
            />
          </section>

          <div className="h-px bg-white/5" />

          <section className="space-y-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                <Network className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-sm font-semibold text-slate-200">Koneksi API</h2>
            </div>

            <IconField
              icon={Network}
              label="Host / IP"
              className="mono"
              required
              value={form.host}
              onChange={(e) => setField("host", e.target.value)}
              placeholder="Masukkan alamat IP atau hostname"
              autoComplete="off"
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <IconField
                icon={Plug}
                label="Port API"
                className="mono input-no-spinner"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={65535}
                value={form.api_port}
                onChange={(e) => setField("api_port", e.target.value)}
                placeholder="Masukkan port API"
                autoComplete="off"
              />
              <IconField
                icon={User}
                label="Username"
                className="mono"
                required
                value={form.username}
                onChange={(e) => setField("username", e.target.value)}
                placeholder="Masukkan username API"
                autoComplete="username"
              />
            </div>

            <IconField
              icon={KeyRound}
              label="Password"
              type="password"
              required
              value={form.password}
              onChange={(e) => setField("password", e.target.value)}
              placeholder="Masukkan password API"
              autoComplete="current-password"
            />
          </section>

          {error && <p className="alert-error">{error}</p>}

          <button type="submit" className="btn-primary w-full" disabled={loading}>
            <Save className="h-4 w-4" />
            {loading ? "Menyimpan…" : "Simpan router"}
          </button>
        </form>
      </div>
    </main>
  );
}
