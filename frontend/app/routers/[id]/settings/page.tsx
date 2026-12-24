"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Network,
  Router as RouterIcon,
  Save,
  Server,
  Settings,
  Trash2,
  User,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { useConfirm } from "@/hooks/useConfirm";
import { api, RouterItem, userFacingError } from "@/lib/api";
import { validateFormEvent } from "@/lib/formValidation";

export default function RouterSettingsPage() {
  const { id } = useParams();
  const rid = String(id);
  const nav = useRouter();
  const [form, setForm] = useState({
    name: "",
    host: "",
    api_port: 8728,
    username: "",
  });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [booting, setBooting] = useState(true);
  const [loading, setLoading] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();

  useEffect(() => {
    setBooting(true);
    api<RouterItem>(`/api/routers/${rid}`)
      .then((r) => {
        setForm({
          name: r.name,
          host: r.host,
          api_port: r.api_port,
          username: r.username,
        });
      })
      .catch((e) => setError(userFacingError(e, "Gagal memuat pengaturan router.")))
      .finally(() => setBooting(false));
  }, [rid]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const formError = validateFormEvent(e);
    if (formError) {
      setError(formError);
      setMsg("");
      return;
    }
    setError("");
    setMsg("");
    setLoading(true);
    try {
      await api(`/api/routers/${rid}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.name,
          host: form.host,
          api_port: form.api_port,
          username: form.username,
        }),
      });
      const test = await api<any>(`/api/routers/${rid}/test-connection`, { method: "POST" });
      setMsg(
        test.ok
          ? `Tersimpan · koneksi OK (${test.diagnostics?.identity || form.host})`
          : "Tersimpan"
      );
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal menyimpan pengaturan."));
    } finally {
      setLoading(false);
    }
  }

  async function remove() {
    const ok = await confirm({
      title: "Hapus router ini?",
      description:
        "Router akan dihapus dari akun Anda. Monitoring dan aturan di aplikasi ini tidak lagi tersedia untuk router tersebut.",
      confirmLabel: "Hapus router",
      cancelLabel: "Batal",
      tone: "danger",
    });
    if (!ok) return;
    await api(`/api/routers/${rid}`, { method: "DELETE" });
    nav.push("/routers");
  }

  function setField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    if (error) setError("");
  }

  if (booting) {
    return <LoadingScreen fullScreen={false} className="min-h-[55vh] rounded-2xl" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {confirmDialog}

      <div className="animate-fade-up flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-400" />
            <h2 className="page-title">Pengaturan</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Kelola identitas dan koneksi API MikroTik untuk router ini.
          </p>
        </div>
        <Link href={`/routers/${rid}`} className="btn-soft w-full sm:w-auto">
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>
      </div>

      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <section className="card animate-fade-up overflow-hidden [animation-delay:0.04s]">
          <div className="border-b border-white/5 bg-white/[0.02] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <RouterIcon className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Identitas router</h3>
                <p className="text-xs text-slate-500">Nama tampilan di dashboard NetDetect</p>
              </div>
            </div>
          </div>
          <div className="space-y-3.5 p-4 sm:p-5">
            <label className="block space-y-1.5 text-sm font-medium text-slate-400">
              Nama
              <div className="input-shell">
                <span className="input-shell__icon" aria-hidden>
                  <Server className="h-4 w-4" />
                </span>
                <input
                  className="input-shell__field"
                  required
                  value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                  placeholder="Masukkan nama tampilan router"
                />
              </div>
            </label>
          </div>
        </section>

        <section className="card animate-fade-up overflow-hidden [animation-delay:0.08s]">
          <div className="border-b border-white/5 bg-white/[0.02] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                <Network className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Koneksi API</h3>
                <p className="text-xs text-slate-500">Host, port, dan username RouterOS</p>
              </div>
            </div>
          </div>
          <div className="grid gap-3.5 p-4 sm:grid-cols-2 sm:p-5">
            <label className="block space-y-1.5 text-sm font-medium text-slate-400 sm:col-span-2">
              Host / IP
              <div className="input-shell">
                <span className="input-shell__icon" aria-hidden>
                  <Network className="h-4 w-4" />
                </span>
                <input
                  className="input-shell__field mono"
                  required
                  value={form.host}
                  onChange={(e) => setField("host", e.target.value)}
                  placeholder="Masukkan alamat IP atau hostname"
                />
              </div>
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-400">
              Port API
              <input
                className="input mono input-no-spinner"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={65535}
                value={form.api_port}
                onChange={(e) => setField("api_port", Number(e.target.value))}
                placeholder="Masukkan port API"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-400">
              Username
              <div className="input-shell">
                <span className="input-shell__icon" aria-hidden>
                  <User className="h-4 w-4" />
                </span>
                <input
                  className="input-shell__field mono"
                  required
                  value={form.username}
                  onChange={(e) => setField("username", e.target.value)}
                  placeholder="Masukkan username API"
                  autoComplete="username"
                />
              </div>
            </label>
          </div>
        </section>

        {msg && <p className="alert-ok animate-fade-up">{msg}</p>}
        {error && <p className="alert-error animate-fade-up">{error}</p>}

        <div className="animate-fade-up flex flex-col gap-2 sm:flex-row sm:justify-end [animation-delay:0.12s]">
          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={loading}>
            <Save className="h-4 w-4" />
            {loading ? "Menyimpan…" : "Simpan & tes koneksi"}
          </button>
        </div>
      </form>

      <section className="card animate-fade-up overflow-hidden border-rose-500/20 [animation-delay:0.16s]">
        <div className="border-b border-rose-500/15 bg-rose-500/[0.06] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <Trash2 className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-rose-200">Zona berbahaya</h3>
              <p className="text-xs text-slate-500">
                Menghapus router tidak bisa dibatalkan dari sini
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="text-sm text-slate-400">
            Hapus <span className="font-medium text-slate-200">{form.name || "router ini"}</span> dari
            akun Anda.
          </p>
          <button type="button" className="btn-danger w-full sm:w-auto" onClick={remove}>
            <Trash2 className="h-4 w-4" />
            Hapus router
          </button>
        </div>
      </section>
    </div>
  );
}
