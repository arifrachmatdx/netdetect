"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, Radio } from "lucide-react";
import { IconField } from "@/components/IconField";
import { ParticleBackground } from "@/components/ParticleBackground";
import { api, setToken, userFacingError } from "@/lib/api";
import { validateFormEvent } from "@/lib/formValidation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const formError = validateFormEvent(e);
    if (formError) {
      setError(formError);
      return;
    }
    setError("");
    setLoading(true);
    try {
      const data = await api<{ access_token: string }>("/api/auth/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ email, password }),
      });
      setToken(data.access_token);
      router.push("/routers");
    } catch (err: unknown) {
      setError(userFacingError(err, "Login gagal. Periksa email dan password Anda."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-3 py-8 sm:px-4 sm:py-10">
      <ParticleBackground />

      <div className="relative z-10 w-full max-w-md animate-fade-up">
        <div className="mb-8 text-center">
          <div className="auth-logo-pulse mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/30 to-indigo-500/30 ring-1 ring-white/10">
            <Radio className="h-7 w-7 text-emerald-300" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">NetDetect</h1>
          <p className="mt-2 text-sm text-slate-400">Masuk ke panel monitoring</p>
        </div>

        <form noValidate onSubmit={onSubmit} className="glass-strong space-y-4 rounded-3xl p-6 sm:p-8">
          <IconField
            icon={Mail}
            label="Email"
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError("");
            }}
            placeholder="Masukkan alamat email Anda"
            autoComplete="email"
          />
          <IconField
            icon={Lock}
            label="Password"
            type="password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError("");
            }}
            placeholder="Masukkan password akun"
            autoComplete="current-password"
          />
          {error && <p className="alert-error">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? "Masuk…" : "Login"}
          </button>
        </form>
      </div>
    </main>
  );
}
