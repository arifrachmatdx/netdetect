"use client";

import { LucideIcon, Search } from "lucide-react";
import { SelectMenu, SelectOption } from "@/components/SelectMenu";

export type TableFilterSelect = {
  key: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  icon?: LucideIcon;
  className?: string;
};

type Props = {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  filters?: TableFilterSelect[];
  className?: string;
};

/** Shared search + SelectMenu filters for table pages. */
export function TableFilters({
  search,
  onSearchChange,
  searchPlaceholder = "Cari…",
  searchLabel = "Cari",
  filters = [],
  className = "",
}: Props) {
  return (
    <div className={`table-filters animate-fade-up ${className}`}>
      <div className="input-shell table-filters__search">
        <span className="input-shell__icon" aria-hidden>
          <Search className="h-4 w-4" />
        </span>
        <input
          className="input-shell__field"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
        />
      </div>
      {filters.map((f) => (
        <div key={f.key} className={`table-filters__select ${f.className || ""}`}>
          <SelectMenu
            icon={f.icon}
            value={f.value}
            onChange={f.onChange}
            options={f.options}
            placeholder={f.placeholder || "Semua"}
          />
        </div>
      ))}
    </div>
  );
}
