"use client";

import { Check, ChevronDown, LucideIcon, Plus } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  icon?: LucideIcon;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

type PanelPos = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

/** Searchable dropdown that also allows typing a new value (e.g. category). */
export function ComboSelect({
  value,
  onChange,
  options,
  placeholder = "Masukkan atau pilih…",
  icon: Icon,
  required,
  disabled,
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<PanelPos | null>(null);
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const filtered = useMemo(() => {
    const needle = value.trim().toLowerCase();
    const base = options.filter((o) => !needle || o.toLowerCase().includes(needle));
    const exact = options.some((o) => o.toLowerCase() === needle);
    if (needle && !exact) return [`__new__:${value.trim()}`, ...base];
    return base;
  }, [options, value]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !triggerWrapRef.current) {
      setPos(null);
      return;
    }
    function update() {
      const el = triggerWrapRef.current;
      if (!el) return;
      const gap = 6;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      const spaceBelow = vh - rect.bottom - gap - 8;
      const maxHeight = Math.min(288, Math.max(120, spaceBelow));
      let left = rect.left;
      if (left + rect.width > vw - 8) left = Math.max(8, vw - 8 - rect.width);
      if (left < 8) left = 8;
      setPos({
        top: rect.bottom + gap,
        left,
        width: rect.width,
        maxHeight,
      });
    }
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    setHi(0);
  }, [value]);

  function pick(raw: string) {
    const next = raw.startsWith("__new__:") ? raw.slice(8) : raw;
    onChange(next);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHi((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (open && filtered[hi] && value.trim()) {
        const raw = filtered[hi];
        const next = raw.startsWith("__new__:") ? raw.slice(8) : raw;
        if (next.toLowerCase() !== value.trim().toLowerCase()) {
          e.preventDefault();
          pick(raw);
          return;
        }
      }
      setOpen(false);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const panel =
    open && mounted && pos
      ? createPortal(
          <div
            ref={panelRef}
            className="select-panel select-panel--portal is-open"
            role="presentation"
            style={{
              top: pos.top,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
            }}
          >
            <ul id={listId} role="listbox" className="select-list">
              {filtered.map((raw, idx) => {
                const isNew = raw.startsWith("__new__:");
                const label = isNew ? raw.slice(8) : raw;
                const active = !isNew && label.toLowerCase() === value.trim().toLowerCase();
                return (
                  <li key={raw} role="option" aria-selected={active}>
                    <button
                      type="button"
                      className={`select-option ${active ? "is-active" : ""} ${idx === hi ? "is-focused" : ""}`}
                      onMouseEnter={() => setHi(idx)}
                      onClick={() => pick(raw)}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
                        {isNew ? <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-400" /> : null}
                        <span className="truncate">
                          {isNew ? `Buat kategori “${label}”` : label}
                        </span>
                      </span>
                      {active ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : null}
                    </button>
                  </li>
                );
              })}
              {!filtered.length && (
                <li className="px-3 py-4 text-center text-sm text-slate-500">Belum ada kategori</li>
              )}
            </ul>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={`select-menu ${open ? "is-open" : ""} ${className}`} ref={rootRef}>
      <div ref={triggerWrapRef} className={`select-trigger is-combo ${open ? "is-open" : ""}`}>
        {Icon ? (
          <span className="select-trigger__icon">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
        <input
          ref={inputRef}
          className="select-trigger__input"
          value={value}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          className="select-trigger__chevron-btn"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Buka daftar"
          onClick={() => {
            setOpen((v) => !v);
            inputRef.current?.focus();
          }}
        >
          <ChevronDown className={`select-trigger__chevron ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {panel}
    </div>
  );
}
