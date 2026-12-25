export type DomainSuggestion = {
  domain: string;
  reason: string;
  /** Unchecked by default; still shown in saran. */
  optional?: boolean;
};

export type SuggestionResult = {
  packName?: string;
  suggestedCategory?: string;
  /** When user typed a keyword (e.g. antigravity), this is the real domain to block as primary. */
  resolvedPrimary?: string;
  items: DomainSuggestion[];
};

type Related = {
  domain: string;
  reason: string;
  optional?: boolean;
};

type Pack = {
  name: string;
  category: string;
  /** Short names that unlock the pack without a full domain, e.g. "antigravity". */
  keywords?: string[];
  /** Canonical domain used when user only typed a keyword. */
  primary: string;
  match: (d: string) => boolean;
  related: Related[];
};

function norm(raw: string): string {
  let d = (raw || "").trim().toLowerCase();
  for (const p of ["https://", "http://"]) {
    if (d.startsWith(p)) d = d.slice(p.length);
  }
  d = d.split("/")[0].split("?")[0];
  if (d.startsWith("www.")) d = d.slice(4);
  return d.replace(/\.$/, "");
}

const PACKS: Pack[] = [
  {
    name: "Antigravity",
    category: "AI IDE",
    keywords: ["antigravity"],
    primary: "antigravity.google",
    match: (d) =>
      d === "antigravity.google" ||
      d.endsWith(".antigravity.google") ||
      d.includes("antigravity") ||
      d.includes("cloudcode-pa"),
    related: [
      { domain: "antigravity.google", reason: "Situs / portal Antigravity" },
      {
        domain: "antigravity-auto-updater-974169037036.us-central1.run.app",
        reason: "Updater IDE Antigravity (penting)",
      },
      {
        domain: "cloudcode-pa.googleapis.com",
        reason: "API AI / Code Assist (inti online)",
      },
      {
        domain: "daily-cloudcode-pa.sandbox.googleapis.com",
        reason: "API sandbox / daily",
      },
      {
        domain: "oauth2.googleapis.com",
        reason: "Token login Google (opsional)",
        optional: true,
      },
      {
        domain: "accounts.google.com",
        reason: "Login Google (opsional, luas)",
        optional: true,
      },
    ],
  },
  {
    name: "Cursor",
    category: "AI IDE",
    keywords: ["cursor"],
    primary: "cursor.com",
    match: (d) =>
      d === "cursor.com" ||
      d.endsWith(".cursor.com") ||
      d === "cursor.sh" ||
      d.endsWith(".cursor.sh") ||
      d.includes("cursorapi.com") ||
      d.includes("cursor-cdn.com") ||
      d.includes("cursorvm.com"),
    related: [
      { domain: "cursor.com", reason: "Situs / dashboard Cursor" },
      { domain: "cursor.sh", reason: "Backend Cursor (wajib)" },
      { domain: "api2.cursor.sh", reason: "API utama Cursor" },
      { domain: "api3.cursor.sh", reason: "Cursor Tab" },
      { domain: "api4.cursor.sh", reason: "Cursor Tab (regional)" },
      { domain: "api5.cursor.sh", reason: "Agent / network layer" },
      { domain: "repo42.cursor.sh", reason: "Codebase search" },
      {
        domain: "authenticate.cursor.sh",
        reason: "Login / auth Cursor",
      },
      {
        domain: "authenticator.cursor.sh",
        reason: "Halaman login Cursor",
      },
      { domain: "cursorapi.com", reason: "Marketplace & API" },
      { domain: "cursor-cdn.com", reason: "CDN update / ekstensi" },
      {
        domain: "downloads.cursor.com",
        reason: "Unduhan / update IDE (opsional)",
        optional: true,
      },
      {
        domain: "cursorvm.com",
        reason: "Cloud VM / Grok Bot (opsional)",
        optional: true,
      },
    ],
  },
  {
    name: "Claude",
    category: "AI Chat",
    keywords: ["claude", "anthropic"],
    primary: "claude.ai",
    match: (d) =>
      d === "claude.ai" ||
      d.endsWith(".claude.ai") ||
      d === "claude.com" ||
      d.endsWith(".claude.com") ||
      d.includes("anthropic.com") ||
      d.includes("claudeusercontent"),
    related: [
      { domain: "claude.ai", reason: "Web app Claude" },
      { domain: "claude.com", reason: "Situs & dokumen Claude" },
      { domain: "api.anthropic.com", reason: "API Claude (wajib)" },
      { domain: "platform.claude.com", reason: "OAuth / platform" },
      { domain: "console.anthropic.com", reason: "Console Anthropic" },
      { domain: "claudeusercontent.com", reason: "Artifacts / konten" },
      {
        domain: "mcp-proxy.anthropic.com",
        reason: "Proxy MCP (opsional)",
        optional: true,
      },
    ],
  },
  {
    name: "ChatGPT",
    category: "AI Chat",
    keywords: ["chatgpt", "openai", "gpt"],
    primary: "chatgpt.com",
    match: (d) =>
      d === "chatgpt.com" ||
      d.endsWith(".chatgpt.com") ||
      d === "openai.com" ||
      d.endsWith(".openai.com") ||
      d.includes("oaistatic") ||
      d.includes("oaiusercontent"),
    related: [
      { domain: "chatgpt.com", reason: "Web ChatGPT" },
      { domain: "chat.openai.com", reason: "Web lama ChatGPT" },
      { domain: "api.openai.com", reason: "API OpenAI (wajib)" },
      { domain: "auth.openai.com", reason: "Login ChatGPT" },
      { domain: "platform.openai.com", reason: "Platform / API keys" },
      { domain: "oaistatic.com", reason: "Aset statis" },
      { domain: "oaiusercontent.com", reason: "File & unggahan" },
      {
        domain: "auth0.openai.com",
        reason: "Auth Auth0 (opsional)",
        optional: true,
      },
      {
        domain: "oaistatsig.com",
        reason: "Telemetri (opsional)",
        optional: true,
      },
    ],
  },
  {
    name: "Devin",
    category: "AI Coding",
    keywords: ["devin", "cognition"],
    primary: "devin.ai",
    match: (d) =>
      d === "devin.ai" ||
      d.endsWith(".devin.ai") ||
      d.includes("cognition.ai"),
    related: [
      { domain: "devin.ai", reason: "Situs Devin" },
      { domain: "app.devin.ai", reason: "Aplikasi Devin" },
      { domain: "api.devin.ai", reason: "API Devin" },
      {
        domain: "docs.devin.ai",
        reason: "Dokumentasi (opsional)",
        optional: true,
      },
    ],
  },
  {
    name: "Gemini",
    category: "AI Chat",
    keywords: ["gemini", "bard"],
    primary: "gemini.google.com",
    match: (d) =>
      d === "gemini.google.com" ||
      d.endsWith(".gemini.google.com") ||
      d === "bard.google.com" ||
      d.includes("generativelanguage") ||
      d.includes("gemini.gstatic"),
    related: [
      { domain: "gemini.google.com", reason: "Web Gemini" },
      { domain: "bard.google.com", reason: "Domain lama Bard" },
      {
        domain: "generativelanguage.googleapis.com",
        reason: "API Gemini (wajib)",
      },
      { domain: "gemini.gstatic.com", reason: "Aset Gemini" },
      {
        domain: "aiplatform.googleapis.com",
        reason: "Vertex / AI Platform",
      },
      {
        domain: "assistant.google.com",
        reason: "Google Assistant (opsional, luas)",
        optional: true,
      },
      {
        domain: "accounts.google.com",
        reason: "Login Google (opsional, luas)",
        optional: true,
      },
    ],
  },
  {
    name: "YouTube",
    category: "Youtube",
    keywords: ["youtube", "yt"],
    primary: "youtube.com",
    match: (d) =>
      d === "youtube.com" ||
      d.endsWith(".youtube.com") ||
      d === "youtu.be" ||
      d.endsWith(".youtu.be") ||
      d.includes("googlevideo") ||
      d.includes("ytimg"),
    related: [
      { domain: "youtu.be", reason: "Tautan pendek YouTube" },
      { domain: "m.youtube.com", reason: "YouTube mobile" },
      { domain: "googlevideo.com", reason: "CDN video (wajib)" },
      { domain: "ytimg.com", reason: "Thumbnail & aset" },
      { domain: "i.ytimg.com", reason: "Gambar video" },
      { domain: "youtubei.googleapis.com", reason: "API aplikasi YouTube" },
      { domain: "youtube-nocookie.com", reason: "Embed tanpa cookie" },
      { domain: "yt3.ggpht.com", reason: "Avatar & gambar profil" },
    ],
  },
  {
    name: "Roblox",
    category: "Roblox",
    keywords: ["roblox"],
    primary: "roblox.com",
    match: (d) =>
      d === "roblox.com" ||
      d.endsWith(".roblox.com") ||
      d === "rbxcdn.com" ||
      d.endsWith(".rbxcdn.com") ||
      d === "rbx.com" ||
      d.endsWith(".rbx.com"),
    related: [
      { domain: "rbxcdn.com", reason: "CDN aset Roblox (wajib)" },
      { domain: "rbx.com", reason: "Layanan Roblox" },
      { domain: "api.roblox.com", reason: "API Roblox" },
      { domain: "gamesjoin.roblox.com", reason: "Masuk game" },
      { domain: "clientsettingscdn.roblox.com", reason: "Pengaturan klien" },
      { domain: "economy.roblox.com", reason: "Ekonomi / item" },
    ],
  },
  {
    name: "TikTok",
    category: "TikTok",
    keywords: ["tiktok"],
    primary: "tiktok.com",
    match: (d) =>
      d === "tiktok.com" ||
      d.endsWith(".tiktok.com") ||
      d.includes("tiktokv") ||
      d.includes("musical.ly"),
    related: [
      { domain: "tiktokv.com", reason: "API / video TikTok" },
      { domain: "musical.ly", reason: "Domain lama TikTok" },
      { domain: "byteoversea.com", reason: "CDN TikTok" },
      { domain: "ibytedtos.com", reason: "Konten TikTok" },
      { domain: "ttlivecdn.com", reason: "Live & streaming" },
    ],
  },
  {
    name: "Instagram / Facebook",
    category: "Sosial media",
    keywords: ["instagram", "facebook", "ig", "fb"],
    primary: "instagram.com",
    match: (d) =>
      d === "instagram.com" ||
      d.endsWith(".instagram.com") ||
      d === "facebook.com" ||
      d.endsWith(".facebook.com") ||
      d === "fb.com" ||
      d.includes("fbcdn") ||
      d.includes("cdninstagram"),
    related: [
      { domain: "cdninstagram.com", reason: "CDN Instagram" },
      { domain: "fbcdn.net", reason: "CDN Facebook / IG" },
      { domain: "facebook.com", reason: "Facebook" },
      { domain: "fb.com", reason: "Tautan pendek FB" },
      { domain: "instagram.com", reason: "Instagram" },
    ],
  },
];

function findPack(d: string): Pack | undefined {
  if (!d) return undefined;
  const byKeyword = PACKS.find((p) =>
    (p.keywords || []).some((k) => {
      if (d === k || d.startsWith(`${k}.`)) return true;
      // Longer keywords may match inside a hostname (e.g. antigravity-auto-updater…)
      return k.length >= 5 && d.includes(k);
    })
  );
  if (byKeyword) return byKeyword;
  return PACKS.find((p) => p.match(d));
}

/** Normalize pasted URL / domain for blocking. */
export function normalizeTypedDomain(raw: string): string {
  return norm(raw);
}

/**
 * Resolve what to block as the main domain.
 * Typing "antigravity" → "antigravity.google".
 */
export function resolveBlockPrimary(raw: string): string {
  const d = norm(raw);
  if (!d) return d;
  const pack = findPack(d);
  if (pack && !d.includes(".")) return pack.primary;
  return d;
}

/** Domains that should be pre-checked (excludes optional). */
export function defaultSelectedDomains(items: DomainSuggestion[]): string[] {
  return items.filter((i) => !i.optional).map((i) => i.domain);
}

/**
 * Related domains to suggest while typing a block target.
 * Excludes the typed apex itself; www is handled automatically by the backend.
 * Keywords like "antigravity" (no dot) also unlock a pack.
 */
export function getDomainSuggestions(raw: string): SuggestionResult {
  const d = norm(raw);
  if (!d || d.length < 2) {
    return { items: [] };
  }

  const pack = findPack(d);
  if (!pack) {
    if (!d.includes(".")) return { items: [] };
    const items: DomainSuggestion[] = [];
    if (!d.startsWith("m.") && d.split(".").length <= 3) {
      items.push({ domain: `m.${d}`, reason: "Versi mobile" });
    }
    return { items };
  }

  const keywordOnly = !d.includes(".");
  const resolvedPrimary = keywordOnly ? pack.primary : undefined;
  const excludeBase = keywordOnly ? pack.primary : d;
  const seen = new Set<string>([excludeBase, `www.${excludeBase}`, d, `www.${d}`]);
  const items: DomainSuggestion[] = [];

  // When user typed only a keyword, surface the real primary domain first.
  if (keywordOnly) {
    items.push({ domain: pack.primary, reason: "Domain utama (wajib)" });
    seen.add(pack.primary);
  }

  for (const rel of pack.related) {
    const rd = norm(rel.domain);
    if (!rd || seen.has(rd)) continue;
    seen.add(rd);
    items.push({
      domain: rd,
      reason: rel.reason,
      optional: rel.optional,
    });
  }

  return {
    packName: pack.name,
    suggestedCategory: pack.category,
    resolvedPrimary,
    items,
  };
}
