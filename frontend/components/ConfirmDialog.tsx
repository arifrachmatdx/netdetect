"use client";

import { AlertTriangle, Ban, FolderPlus, HelpCircle, LogOut, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { ComboSelect } from "@/components/ComboSelect";

export type ConfirmTone = "danger" | "warning" | "neutral" | "block";

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  busy?: boolean;
  /** Optional combo field (same UX as Blokir Domain category). */
  input?: {
    label?: string;
    placeholder?: string;
    defaultValue?: string;
    required?: boolean;
  };
  suggestions?: string[];
  onConfirm: (value?: string) => void;
  onCancel: () => void;
};

const TONE = {
  danger: {
    Icon: Trash2,
    iconWrap: "bg-rose-500/15 text-rose-300 ring-rose-500/20",
    confirmClass: "btn-danger",
  },
  warning: {
    Icon: AlertTriangle,
    iconWrap: "bg-amber-500/15 text-amber-300 ring-amber-500/20",
    confirmClass: "btn-danger",
  },
  neutral: {
    Icon: HelpCircle,
    iconWrap: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/20",
    confirmClass: "btn-primary",
  },
  block: {
    Icon: Ban,
    iconWrap: "bg-rose-500/15 text-rose-300 ring-rose-500/20",
    confirmClass: "btn-danger",
  },
} as const;

function iconFor(tone: ConfirmTone, title: string) {
  if (/keluar|logout/i.test(title)) return LogOut;
  if (/buka blokir|buka semua/i.test(title)) return Ban;
  return TONE[tone].Icon;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Lanjutkan",
  cancelLabel = "Batal",
  tone = "danger",
  busy = false,
  input,
  suggestions = [],
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [value, setValue] = useState(input?.defaultValue || "");
  const [localError, setLocalError] = useState("");
  const { iconWrap, confirmClass } = TONE[tone];
  const Icon = iconFor(tone, title);

  useEffect(() => {
    if (!open) return;
    setValue(input?.defaultValue || "");
    setLocalError("");
  }, [open, input?.defaultValue]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => {
      if (!input) cancelRef.current?.focus();
    }, 40);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, busy, onCancel, input]);

  if (!open) return null;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (input?.required && !value.trim()) {
      setLocalError("Nama kategori wajib diisi");
      return;
    }
    setLocalError("");
    onConfirm(input ? value.trim() : undefined);
  }

  return (
    <div className="confirm-root" role="presentation">
      <button
        type="button"
        className="confirm-backdrop"
        aria-label="Tutup dialog"
        disabled={busy}
        onClick={() => !busy && onCancel()}
      />
      <div
        className="confirm-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
      >
        <button
          type="button"
          className="confirm-close"
          aria-label="Tutup"
          disabled={busy}
          onClick={onCancel}
        >
          <X className="h-4 w-4" />
        </button>

        <div className={`confirm-icon ring-1 ${iconWrap}`}>
          <Icon className="h-5 w-5" />
        </div>

        <h3 id={titleId} className="confirm-title">
          {title}
        </h3>
        {description ? (
          <p id={descId} className="confirm-desc">
            {description}
          </p>
        ) : null}

        {input ? (
          <form noValidate className="confirm-form" onSubmit={submit}>
            {input.label ? <p className="confirm-label">{input.label}</p> : null}
            <ComboSelect
              icon={FolderPlus}
              value={value}
              onChange={(next) => {
                setValue(next);
                setLocalError("");
              }}
              options={suggestions}
              placeholder={input.placeholder || "Masukkan atau pilih kategori"}
              disabled={busy}
            />
            {localError ? <p className="alert-error">{localError}</p> : null}
          </form>
        ) : null}

        <div className="confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="btn-soft flex-1"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`${confirmClass} flex-1`}
            disabled={busy}
            onClick={() => submit()}
          >
            {busy ? "Memproses…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
