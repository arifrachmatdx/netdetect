const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("nd_token");
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("nd_token", token);
  else localStorage.removeItem("nd_token");
}

const TECH_NOISE =
  /traceback|stack|exception|httpexception|typeerror|referenceerror|syntaxerror|at\s+\w+\s*\(|\.py:\d+|node_modules|webpack|digest|failed to fetch|networkerror|econnrefused|cors|undefined is not|cannot read prop/i;

function looksTechnical(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (TECH_NOISE.test(t)) return true;
  if (/^\s*\{[\s\S]*\}\s*$/.test(t)) return true;
  if (/^\s*\[/.test(t) && t.includes('"loc"')) return true;
  if (t.length > 220) return true;
  return false;
}

function friendlyApiMessage(detail: unknown, status: number): string {
  if (typeof detail === "string" && detail.trim()) {
    const lower = detail.toLowerCase();
    if (lower.includes("email") && (lower.includes("valid") || lower.includes("special-use") || lower.includes("@-sign"))) {
      return "Format email tidak valid. Gunakan email seperti nama@domain.com";
    }
    if (looksTechnical(detail)) {
      return statusMessage(status);
    }
    return detail.trim();
  }

  if (Array.isArray(detail)) {
    const parts = detail.map((d: any) => {
      const loc = Array.isArray(d?.loc) ? d.loc.filter((x: unknown) => x !== "body").join(".") : "";
      const msg = String(d?.msg || "");
      const lower = msg.toLowerCase();
      const field =
        loc === "email"
          ? "Email"
          : loc === "password"
            ? "Password"
            : loc === "full_name"
              ? "Nama"
              : loc === "host"
                ? "Host"
                : loc === "api_port"
                  ? "Port"
                  : loc || "Data";

      if (lower.includes("email") || lower.includes("@-sign") || lower.includes("special-use") || lower.includes("not a valid email")) {
        return "Format email tidak valid. Gunakan email seperti nama@domain.com";
      }
      if (lower.includes("at least") && lower.includes("character")) {
        return `${field} terlalu pendek. Periksa kembali isian Anda.`;
      }
      if (lower.includes("field required") || lower.includes("missing")) {
        return `${field} wajib diisi.`;
      }
      if (msg && !looksTechnical(msg)) return `${field}: ${msg}`;
      return null;
    }).filter(Boolean);

    if (parts.length) {
      return Array.from(new Set(parts)).join(" ");
    }
  }

  return statusMessage(status);
}

function statusMessage(status: number): string {
  if (status === 0) return "Tidak bisa terhubung ke server. Periksa koneksi internet Anda.";
  if (status === 400) return "Data yang dikirim belum lengkap atau belum sesuai. Periksa kembali isian Anda.";
  if (status === 401) return "Email atau password salah, atau sesi Anda sudah berakhir.";
  if (status === 403) return "Anda tidak memiliki akses untuk tindakan ini.";
  if (status === 404) return "Data atau halaman yang dicari tidak ditemukan.";
  if (status === 408 || status === 504) return "Server terlalu lama merespons. Coba lagi sebentar.";
  if (status === 409) return "Data bentrok dengan yang sudah ada. Periksa kembali lalu coba lagi.";
  if (status === 422) return "Ada isian yang belum sesuai. Periksa kembali formulir Anda.";
  if (status === 429) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (status >= 500) return "Terjadi gangguan di server. Coba lagi sebentar.";
  return "Terjadi kesalahan. Periksa isian Anda lalu coba lagi.";
}

/** Convert any thrown value into a short, user-friendly Indonesian message. */
export function userFacingError(err: unknown, fallback = "Terjadi kesalahan. Coba lagi sebentar."): string {
  if (err == null) return fallback;

  if (typeof err === "string") {
    return looksTechnical(err) ? fallback : err.trim() || fallback;
  }

  const anyErr = err as { message?: string; name?: string; status?: number };
  const raw = String(anyErr?.message || "").trim();
  if (!raw) return fallback;

  const lower = raw.toLowerCase();
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("network request failed")
  ) {
    return "Tidak bisa terhubung ke server. Periksa koneksi internet Anda.";
  }
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("abort")) {
    return "Koneksi terlalu lama. Coba lagi sebentar.";
  }
  if (looksTechnical(raw)) return fallback;
  return raw;
}

export async function api<T = any>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const h = new Headers(headers || {});
  h.set("Content-Type", "application/json");
  if (auth) {
    const token = getToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...rest, headers: h });
  } catch {
    throw new Error(statusMessage(0));
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error(friendlyApiMessage(data?.detail ?? data?.error, res.status));
  }
  return data as T;
}

export type RouterItem = {
  id: number;
  name: string;
  host: string;
  api_port: number;
  username: string;
  created_at: string;
  updated_at: string;
};

export type UserRole = "super_admin" | "admin" | "user";

export type User = {
  id: number;
  email: string;
  full_name: string;
  role?: UserRole | string;
  created_at?: string;
};

export function canManageAccounts(user?: User | null): boolean {
  const role = user?.role || "user";
  return role === "super_admin" || role === "admin";
}

export function roleLabel(role?: string | null): string {
  if (role === "super_admin") return "Super Admin";
  if (role === "admin") return "Admin";
  return "User";
}
