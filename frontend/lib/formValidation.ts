/** Custom form validation messages (replace native browser balloons). */

const LABELS: Record<string, string> = {
  email: "Email",
  password: "Password",
  "full-name": "Nama",
  nama: "Nama",
  name: "Nama",
  host: "Host / IP",
  "host-/-ip": "Host / IP",
  "port-api": "Port API",
  username: "Username",
  domain: "Domain",
  kategori: "Kategori",
};

function fieldLabel(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  const byId = el.id ? LABELS[el.id] : undefined;
  if (byId) return byId;
  const byName = el.name ? LABELS[el.name] : undefined;
  if (byName) return byName;
  const aria = el.getAttribute("aria-label");
  if (aria) return aria;
  const label = el.closest("label")?.childNodes;
  if (label) {
    for (const node of Array.from(label)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent || "").trim();
        if (t) return t;
      }
    }
  }
  return "Field ini";
}

export function validateFormElement(form: HTMLFormElement): string | null {
  if (form.checkValidity()) return null;

  const invalid = form.querySelector(":invalid") as
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLTextAreaElement
    | null;
  if (!invalid) return "Periksa kembali isian form.";

  const label = fieldLabel(invalid);
  const v = invalid.validity;

  if (v.valueMissing) return `${label} wajib diisi.`;
  if (v.typeMismatch && invalid.type === "email") {
    return "Format email tidak valid. Masukkan email yang benar.";
  }
  if (v.typeMismatch) return `${label} formatnya tidak valid.`;
  if (v.tooShort) {
    const min = (invalid as HTMLInputElement).minLength;
    return `${label} minimal ${min} karakter (saat ini ${(invalid as HTMLInputElement).value.length}).`;
  }
  if (v.tooLong) {
    const max = (invalid as HTMLInputElement).maxLength;
    return `${label} maksimal ${max} karakter.`;
  }
  if (v.rangeUnderflow || v.rangeOverflow) {
    const min = (invalid as HTMLInputElement).min;
    const max = (invalid as HTMLInputElement).max;
    if (min && max) return `${label} harus antara ${min}–${max}.`;
    if (min) return `${label} minimal ${min}.`;
    if (max) return `${label} maksimal ${max}.`;
  }
  if (v.patternMismatch) return `${label} formatnya tidak sesuai.`;
  if (v.stepMismatch) return `${label} nilainya tidak valid.`;

  return `${label} belum diisi dengan benar.`;
}

/** Call at start of onSubmit. Returns error message or null if OK. */
export function validateFormEvent(e: { currentTarget: EventTarget | null }): string | null {
  const form = e.currentTarget as HTMLFormElement | null;
  if (!form || typeof form.checkValidity !== "function") return null;
  return validateFormElement(form);
}
