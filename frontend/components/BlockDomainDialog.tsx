"use client";

import { Ban, FolderPlus, Smartphone, X } from "lucide-react";
import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { ComboSelect } from "@/components/ComboSelect";
import { SelectMenu, SelectOption } from "@/components/SelectMenu";

export type BlockDeviceOption = {
  mac_address: string;
  label: string;
  ip_address?: string;
  hostname?: string;
};

export type BlockDomainResult = {
  category: string;
  scope: "global" | "device";
  mac_address?: string;
  ip_address?: string;
  hostname?: string;
};

type Props = {
  open: boolean;
  domain: string;
  categories: string[];
  devices: BlockDeviceOption[];
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (result: BlockDomainResult) => void;
};

export function BlockDomainDialog({
  open,
  domain,
  categories,
  devices,
  busy = false,
  onCancel,
  onConfirm,
}: Props) {
  const titleId = useId();
  const descId = useId();
  const [scope, setScope] = useState<"global" | "device">("global");
  const [mac, setMac] = useState("");
  const [category, setCategory] = useState("");
  const [localError, setLocalError] = useState("");

  const deviceOptions: SelectOption[] = useMemo(
    () =>
      devices.map((d) => ({
        value: d.mac_address,
        label: d.label,
        hint: d.ip_address || d.mac_address,
      })),
    [devices]
  );

  useEffect(() => {
    if (!open) return;
    setScope("global");
    setMac("");
    setCategory("");
    setLocalError("");
  }, [open, domain]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const cat = category.trim();
    if (!cat) {
      setLocalError("Nama kategori wajib diisi");
      return;
    }
    if (scope === "device") {
      if (!mac) {
        setLocalError("Pilih perangkat yang ingin dibatasi");
        return;
      }
      const device = devices.find((d) => d.mac_address === mac);
      if (!device) {
        setLocalError("Perangkat tidak ditemukan");
        return;
      }
      setLocalError("");
      onConfirm({
        category: cat,
        scope: "device",
        mac_address: device.mac_address,
        ip_address: device.ip_address,
        hostname: device.hostname || device.label,
      });
      return;
    }
    setLocalError("");
    onConfirm({ category: cat, scope: "global" });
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
        className="confirm-panel confirm-panel--wide"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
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

        <div className="confirm-icon ring-1 bg-rose-500/15 text-rose-300 ring-rose-500/20">
          <Ban className="h-5 w-5" />
        </div>

        <h3 id={titleId} className="confirm-title">
          Blokir domain ini?
        </h3>
        <p id={descId} className="confirm-desc">
          Domain <span className="mono break-all text-slate-200">{domain}</span> akan
          diblokir. Pilih cakupan dan kategori.
        </p>

        <form noValidate className="confirm-form" onSubmit={submit}>
          <p className="confirm-label">Cakupan</p>
          <div className="seg-track">
            <button
              type="button"
              className={`seg-btn ${scope === "global" ? "seg-btn-active" : ""}`}
              disabled={busy}
              onClick={() => {
                setScope("global");
                setLocalError("");
              }}
            >
              Semua perangkat
            </button>
            <button
              type="button"
              className={`seg-btn seg-btn-indigo ${scope === "device" ? "seg-btn-active" : ""}`}
              disabled={busy}
              onClick={() => {
                setScope("device");
                setLocalError("");
              }}
            >
              Satu perangkat
            </button>
          </div>

          {scope === "device" ? (
            <div className="grid gap-1.5">
              <p className="confirm-label">Perangkat</p>
              <SelectMenu
                icon={Smartphone}
                searchable
                value={mac}
                onChange={(v) => {
                  setMac(v);
                  setLocalError("");
                }}
                options={deviceOptions}
                placeholder="Pilih perangkat yang ingin dibatasi"
                searchPlaceholder="Cari nama, IP, atau MAC…"
                disabled={busy || !deviceOptions.length}
              />
              {!deviceOptions.length ? (
                <p className="text-xs text-slate-500">
                  Tidak ada perangkat aktif. Pastikan perangkat terhubung lalu coba lagi.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <p className="confirm-label">Kategori</p>
            <ComboSelect
              icon={FolderPlus}
              value={category}
              onChange={(next) => {
                setCategory(next);
                setLocalError("");
              }}
              options={categories}
              placeholder="Masukkan atau pilih kategori"
              disabled={busy}
            />
          </div>

          {localError ? <p className="alert-error">{localError}</p> : null}
        </form>

        <div className="confirm-actions">
          <button type="button" className="btn-soft flex-1" disabled={busy} onClick={onCancel}>
            Batal
          </button>
          <button type="button" className="btn-danger flex-1" disabled={busy} onClick={() => submit()}>
            {busy ? "Memproses…" : "Blokir"}
          </button>
        </div>
      </div>
    </div>
  );
}
