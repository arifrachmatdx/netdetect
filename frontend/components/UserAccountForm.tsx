"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Mail, Save, Shield, User as UserIcon } from "lucide-react";
import { IconField } from "@/components/IconField";
import { LoadingScreen } from "@/components/LoadingScreen";
import { ParticleBackground } from "@/components/ParticleBackground";
import { SelectMenu } from "@/components/SelectMenu";
import {
  api,
  canManageAccounts,
  getToken,
  roleLabel,
  setToken,
  User,
  userFacingError,
} from "@/lib/api";
import { validateFormEvent } from "@/lib/formValidation";

type Props = {
  mode: "create" | "edit";
  userId?: number;
};

type FormState = {
  full_name: string;
  email: string;
  password: string;
  role: string;
};

export function UserAccountForm({ mode, userId }: Props) {
  const router = useRouter();
  const [allowedRoles, setAllowedRoles] = useState<string[]>(["user"]);
  const [form, setForm] = useState<FormState>({
    full_name: "",
    email: "",
    password: "",
    role: "user",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const roleOptions = useMemo(
    () => allowedRoles.map((r) => ({ value: r, label: roleLabel(r) })),
    [allowedRoles]
  );

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    (async () => {
      try {
        const me = await api<User>("/api/auth/me");
        if (!canManageAccounts(me)) {
          router.replace("/routers");
          return;
        }
        const roles = await api<{ roles: string[] }>("/api/users/manageable-roles");
        const allowed = roles.roles?.length ? roles.roles : ["user"];
        setAllowedRoles(allowed);

        if (mode === "edit" && userId) {
          const list = await api<User[]>("/api/users");
          const target = list.find((u) => u.id === userId);
          if (!target) {
            setError("Akun tidak ditemukan atau di luar wewenang Anda.");
            setLoading(false);
            return;
          }
          setForm({
            full_name: target.full_name || "",
            email: target.email,
            password: "",
            role: allowed.includes(String(target.role)) ? String(target.role) : allowed[0],
          });
        } else {
          setForm((f) => ({ ...f, role: allowed[0] || "user" }));
        }
      } catch (err: unknown) {
        const msg = userFacingError(err, "Gagal memuat data akun.");
        setError(msg);
        if (/sesi|login|password|401|token/i.test(String((err as Error)?.message || msg))) {
          setToken(null);
          router.replace("/login");
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [mode, userId, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const formError = validateFormEvent(e);
    if (formError) {
      setError(formError);
      return;
    }
    if (mode === "create" && form.password.length < 6) {
      setError("Password minimal 6 karakter.");
      return;
    }
    if (mode === "edit" && form.password && form.password.length < 6) {
      setError("Password baru minimal 6 karakter.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (mode === "create") {
        await api("/api/users", {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name.trim(),
            email: form.email.trim(),
            password: form.password,
            role: form.role,
          }),
        });
      } else if (userId) {
        const body: Record<string, string> = {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          role: form.role,
        };
        if (form.password.trim()) body.password = form.password;
        await api(`/api/users/${userId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      }
      router.push("/users");
    } catch (err: unknown) {
      setError(userFacingError(err, "Gagal menyimpan akun."));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <ParticleBackground />
      <div className="relative z-10 mx-auto max-w-lg px-3 py-6 sm:px-4 sm:py-10">
        <Link
          href="/users"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400 transition hover:gap-2.5 hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke daftar akun
        </Link>

        <div className="mt-6 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/25 to-indigo-500/20 ring-1 ring-white/10">
              <UserIcon className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400/90">
                NetDetect
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
                {mode === "create" ? "Tambah akun" : "Edit akun"}
              </h1>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-400">
            {mode === "create"
              ? "Buat akun baru sesuai wewenang role Anda."
              : "Ubah data akun. Kosongkan password jika tidak ingin diganti."}
          </p>
        </div>

          <form
            noValidate
            onSubmit={onSubmit}
            className="glass-strong mt-6 animate-fade-up space-y-3.5 rounded-3xl p-5 sm:p-7 [animation-delay:0.06s]"
          >
            <IconField
              icon={UserIcon}
              label="Nama"
              value={form.full_name}
              onChange={(e) => {
                setForm({ ...form, full_name: e.target.value });
                if (error) setError("");
              }}
              placeholder="Masukkan nama lengkap"
            />
            <IconField
              icon={Mail}
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
                if (error) setError("");
              }}
              placeholder="Masukkan email login"
            />
            <IconField
              icon={KeyRound}
              label={mode === "edit" ? "Password baru (opsional)" : "Password"}
              type="password"
              required={mode === "create"}
              minLength={mode === "create" ? 6 : undefined}
              value={form.password}
              onChange={(e) => {
                setForm({ ...form, password: e.target.value });
                if (error) setError("");
              }}
              placeholder={
                mode === "edit" ? "Isi hanya jika ingin ganti password" : "Minimal 6 karakter"
              }
              autoComplete="new-password"
            />

            <label className="block space-y-1.5 text-sm font-medium text-slate-400">
              Role
              <SelectMenu
                icon={Shield}
                value={form.role}
                onChange={(v) => {
                  setForm({ ...form, role: v });
                  if (error) setError("");
                }}
                options={roleOptions}
                placeholder="Pilih role akun"
              />
            </label>

            {error && <p className="alert-error">{error}</p>}

            <button type="submit" className="btn-primary w-full" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Menyimpan…" : mode === "create" ? "Buat akun" : "Simpan perubahan"}
            </button>
          </form>
      </div>
    </main>
  );
}
