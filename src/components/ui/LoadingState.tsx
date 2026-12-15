import React from 'react';
import { Loader2 } from 'lucide-react';

export function LoadingState({
  label = 'Memuat data...',
  rows = 4,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-center gap-2.5 text-xs font-bold text-slate-600">
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-sky-600" />
        <span>{label}</span>
      </div>
      <div className="mt-5 animate-pulse space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-12 rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
