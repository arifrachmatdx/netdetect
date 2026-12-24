"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SelectMenu } from "@/components/SelectMenu";
import { PAGE_SIZE_OPTIONS } from "@/hooks/usePagination";

type Props = {
  page: number;
  totalPages: number;
  pageSize: number;
  total: number;
  from: number;
  to: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

export function PaginationBar({
  page,
  totalPages,
  pageSize,
  total,
  from,
  to,
  onPageChange,
  onPageSizeChange,
}: Props) {
  const sizeOptions = useMemo(
    () => PAGE_SIZE_OPTIONS.map((n) => ({ value: String(n), label: String(n) })),
    []
  );

  if (total === 0) return null;

  return (
    <div className="pagination-bar">
      <div className="pagination-bar__meta">
        <span>
          Menampilkan <span className="font-semibold text-slate-200">{from}–{to}</span> dari{" "}
          <span className="font-semibold text-slate-200">{total}</span>
        </span>
        <div className="inline-flex items-center gap-1.5">
          <span>Per halaman</span>
          <SelectMenu
            size="sm"
            placement="top"
            className="pagination-select"
            value={String(pageSize)}
            onChange={(v) => onPageSizeChange(Number(v))}
            options={sizeOptions}
            placeholder="10"
          />
        </div>
      </div>

      <div className="pagination-bar__nav">
        <button
          type="button"
          className="pagination-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[4.5rem] text-center text-xs font-medium text-slate-300">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="pagination-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
