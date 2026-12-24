"use client";

import { Check, Sparkles } from "lucide-react";
import { DomainSuggestion } from "@/lib/blockSuggestions";

type Props = {
  packName?: string;
  items: DomainSuggestion[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
};

export function DomainSuggest({ packName, items, selected, onChange, disabled }: Props) {
  if (!items.length) return null;

  const allSelected = items.every((i) => selected.includes(i.domain));

  function toggle(domain: string) {
    if (disabled) return;
    if (selected.includes(domain)) {
      onChange(selected.filter((d) => d !== domain));
    } else {
      onChange([...selected, domain]);
    }
  }

  function toggleAll() {
    if (disabled) return;
    if (allSelected) onChange([]);
    else onChange(items.map((i) => i.domain));
  }

  return (
    <div className="domain-suggest">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300/90">
          <Sparkles className="h-3.5 w-3.5" />
          {packName
            ? `Saran domain terkait ${packName}`
            : "Saran domain terkait"}
        </p>
        <button
          type="button"
          className="text-[11px] font-semibold text-slate-400 hover:text-slate-200"
          disabled={disabled}
          onClick={toggleAll}
        >
          {allSelected ? "Hapus semua" : "Pilih semua"}
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Domain opsional tidak tercentang otomatis. Centang yang dibutuhkan, lalu tekan Blokir.
      </p>
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {items.map((item) => {
          const on = selected.includes(item.domain);
          return (
            <li key={item.domain}>
              <button
                type="button"
                disabled={disabled}
                title={item.reason}
                onClick={() => toggle(item.domain)}
                className={`domain-suggest__chip ${on ? "is-on" : ""}`}
              >
                <span className={`domain-suggest__check ${on ? "is-on" : ""}`}>
                  {on ? <Check className="h-3 w-3" /> : null}
                </span>
                <span className="min-w-0 text-left">
                  <span className="block truncate font-medium">
                    {item.domain}
                    {item.optional ? (
                      <span className="ml-1 text-[9px] font-normal uppercase tracking-wide opacity-60">
                        opsional
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate text-[10px] opacity-70">{item.reason}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
