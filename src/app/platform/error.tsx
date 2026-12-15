'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';

export default function PlatformErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
      <main
        role="alert"
        className="w-full max-w-lg rounded-3xl border border-rose-200 bg-white p-7 shadow-sm sm:p-9"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>

        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-rose-600">
          Platform Runtime Error
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
          Terjadi Kendala Saat Memuat Konsol
        </h1>
        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          Permintaan ke server atau database Supabase tidak dapat diselesaikan saat ini. Tidak ada
          data sensitif yang terekspos. Silakan coba muat ulang halaman.
        </p>

        {error?.digest && (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-500">
            Ref ID: {error.digest}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Coba Lagi</span>
          </button>

          <Link
            href="/platform"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Ke Overview</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
