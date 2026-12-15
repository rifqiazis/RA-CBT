import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalCount: number;
  rangeStart: number;
  rangeEnd: number;
  itemLabel?: string;
  previousHref?: string | null;
  nextHref?: string | null;
  onPageChange?: (nextPage: number) => void;
}

export function Pagination({
  page,
  totalPages,
  totalCount,
  rangeStart,
  rangeEnd,
  itemLabel = 'data',
  previousHref,
  nextHref,
  onPageChange,
}: PaginationProps) {
  const hasPrev = page > 1;
  const hasNext = page < totalPages && totalCount > 0;

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <span>
        {totalCount === 0
          ? `0 ${itemLabel}`
          : `Menampilkan ${rangeStart}–${rangeEnd} dari ${totalCount} ${itemLabel}`}
      </span>

      <div className="flex items-center gap-2">
        {hasPrev && previousHref ? (
          <Link
            href={previousHref}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Sebelumnya</span>
          </Link>
        ) : hasPrev && onPageChange ? (
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Sebelumnya</span>
          </button>
        ) : (
          <span className="inline-flex min-h-[36px] cursor-not-allowed items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-300">
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Sebelumnya</span>
          </span>
        )}

        <span className="px-2 text-[11px] font-bold text-slate-600">
          Hal. {page} / {Math.max(1, totalPages)}
        </span>

        {hasNext && nextHref ? (
          <Link
            href={nextHref}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        ) : hasNext && onPageChange ? (
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="inline-flex min-h-[36px] cursor-not-allowed items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-300">
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    </div>
  );
}
