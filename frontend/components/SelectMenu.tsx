"use client";

import { ChevronDown, LucideIcon, Search } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type SelectOption = {
  value: string;
  label: string;
  hint?: string;
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  icon?: LucideIcon;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  allowClear?: boolean;
  size?: "md" | "sm";
  placement?: "bottom" | "top";
};

type PanelPos = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: "bottom" | "top";
};

function computePanelPos(trigger: HTMLElement, preferred: "bottom" | "top"): PanelPos {
  const gap = 6;
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const spaceBelow = vh - rect.bottom - gap - 8;
  const spaceAbove = rect.top - gap - 8;
  let nextPlacement = preferred;
  if (preferred === "bottom" && spaceBelow < 140 && spaceAbove > spaceBelow) {
    nextPlacement = "top";
  } else if (preferred === "top" && spaceAbove < 140 && spaceBelow > spaceAbove) {
    nextPlacement = "bottom";
  }
  const maxHeight = Math.min(288, Math.max(120, nextPlacement === "bottom" ? spaceBelow : spaceAbove));
  const width = rect.width;
  let left = rect.left;
  if (left + width > vw - 8) left = Math.max(8, vw - 8 - width);
  if (left < 8) left = 8;

  return {
    top: nextPlacement === "bottom" ? rect.bottom + gap : rect.top - gap,
    left,
    width,
    maxHeight,
    placement: nextPlacement,
  };
}

export function SelectMenu({
  value,
  onChange,
  options,
  placeholder = "Pilih opsi",
  searchable = false,
  searchPlaceholder = "Ketik untuk mencari…",
  icon: Icon,
  required,
  disabled,
  className = "",
  allowClear = false,
  size = "md",
  placement = "bottom",
}: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<PanelPos | null>(null);
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find(
    (o) => o.value === value || o.value.toLowerCase() === String(value || "").toLowerCase()
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((o) => {
      const hay = `${o.label} ${o.hint || ""} ${o.value}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [options, q]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPos(null);
      return;
    }
    function update() {
      if (!triggerRef.current) return;
      setPos(computePanelPos(triggerRef.current, placement));
    }
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, placement, filtered.length, searchable]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setHi(0);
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
  }, [q]);

  function pick(v: string) {
    onChange(v);
    setOpen(false);
  }

  function onTriggerKey(e: React.KeyboardEvent) {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
    }
  }

  function onListKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = filtered[hi];
      if (item) pick(item.value);
    }
  }

  const triggerLabel = selected
    ? selected.hint
      ? `${selected.label} · ${selected.hint}`
      : selected.label
    : placeholder;

  const panel =
    open && mounted && pos
      ? createPortal(
          <div
            ref={panelRef}
            className={`select-panel select-panel--portal is-open ${
              pos.placement === "top" ? "select-panel--portal-top" : ""
            } ${size === "sm" ? "select-panel--sm" : ""}`}
            role="presentation"
            style={{
              top: pos.placement === "bottom" ? pos.top : undefined,
              bottom: pos.placement === "top" ? window.innerHeight - pos.top : undefined,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
            }}
          >
            {searchable && (
              <div className="select-search">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={onListKey}
                  placeholder={searchPlaceholder}
                  className="select-search__input"
                />
              </div>
            )}
            <ul
              id={listId}
              role="listbox"
              className="select-list"
              tabIndex={-1}
              onKeyDown={onListKey}
            >
              {allowClear && value ? (
                <li role="option" aria-selected={false}>
                  <button type="button" className="select-option is-muted" onClick={() => pick("")}>
                    Hapus pilihan
                  </button>
                </li>
              ) : null}
              {filtered.map((o, idx) => {
                const active = o.value === value;
                const focused = idx === hi;
                return (
                  <li key={o.value} role="option" aria-selected={active}>
                    <button
                      type="button"
                      className={`select-option ${active ? "is-active" : ""} ${focused ? "is-focused" : ""}`}
                      onMouseEnter={() => setHi(idx)}
                      onClick={() => pick(o.value)}
                    >
                      <span className="min-w-0 flex-1 text-left">
                        <span className="block truncate">{o.label}</span>
                        {o.hint ? (
                          <span className="mt-0.5 block truncate text-[11px] text-slate-500">{o.hint}</span>
                        ) : null}
                      </span>
                      {active ? <span className="select-check">✓</span> : null}
                    </button>
                  </li>
                );
              })}
              {!filtered.length && (
                <li className="px-3 py-4 text-center text-sm text-slate-500">Tidak ada hasil</li>
              )}
            </ul>
          </div>,
          document.body
        )
      : null;

  return (
    <div
      className={`select-menu ${size === "sm" ? "select-menu--sm" : ""} ${open ? "is-open" : ""} ${className}`}
      ref={rootRef}
      data-required={required ? "true" : undefined}
      data-empty={!value ? "true" : undefined}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`select-trigger ${open ? "is-open" : ""} ${!selected ? "is-placeholder" : ""}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-required={required || undefined}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={onTriggerKey}
      >
        {Icon ? (
          <span className="select-trigger__icon">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
        <span className="select-trigger__label truncate">{triggerLabel}</span>
        <ChevronDown className={`select-trigger__chevron ${open ? "rotate-180" : ""}`} />
      </button>
      {panel}
    </div>
  );
}
