const TZ = "Asia/Jakarta";

export function getWibParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return map;
}

export function getWibHour(date = new Date()): number {
  const hour = getWibParts(date).hour;
  return Number(hour);
}

/** WIB greeting buckets per product rules */
export function getWibGreeting(date = new Date()): string {
  const h = getWibHour(date);
  if (h >= 4 && h <= 10) return "Selamat Pagi";
  if (h >= 11 && h <= 14) return "Selamat Siang";
  if (h >= 15 && h <= 17) return "Selamat Sore";
  return "Selamat Malam";
}

export function formatWibClock(date = new Date()): string {
  const p = getWibParts(date);
  return `${p.hour}:${p.minute}:${p.second}`;
}

export function formatWibDate(date = new Date()): string {
  const p = getWibParts(date);
  return `${p.weekday}, ${p.day} ${p.month}`;
}

export function displayName(user?: { full_name?: string; email?: string } | null): string {
  if (!user) return "Admin";
  const name = (user.full_name || "").trim();
  if (name) return name.split(/\s+/)[0];
  const email = user.email || "";
  if (email.includes("@")) return email.split("@")[0];
  return "Admin";
}
