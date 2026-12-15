import Link from 'next/link';
import { AlertTriangle, RefreshCw, Settings } from 'lucide-react';

interface PlatformStateNoticeProps {
  variant: 'unconfigured' | 'error';
  title: string;
  message: string;
  retryHref?: string;
}

export function PlatformStateNotice({
  variant,
  title,
  message,
  retryHref,
}: PlatformStateNoticeProps) {
  const isUnconfigured = variant === 'unconfigured';

  return (
    <section
      role="alert"
      className={`rounded-2xl border p-6 shadow-sm ${
        isUnconfigured
          ? 'border-amber-200 bg-amber-50 text-amber-950'
          : 'border-rose-200 bg-rose-50 text-rose-950'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isUnconfigured
              ? 'bg-amber-100 text-amber-800'
              : 'bg-rose-100 text-rose-700'
          }`}
        >
          {isUnconfigured ? (
            <Settings className="h-5 w-5" />
          ) : (
            <AlertTriangle className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-extrabold">{title}</h2>
          <p
            className={`mt-1 text-xs leading-relaxed ${
              isUnconfigured ? 'text-amber-900' : 'text-rose-900'
            }`}
          >
            {message}
          </p>

          {isUnconfigured && (
            <div className="mt-4 rounded-xl border border-amber-200/80 bg-white/80 p-3.5 text-[11px] text-slate-700">
              <p className="font-bold text-slate-900">Langkah aktivasi environment:</p>
              <p className="mt-1">
                1. Tambahkan <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
                <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> pada <code>.env.local</code>.
              </p>
              <p className="mt-0.5">
                2. Jalankan migrasi <code>supabase/migrations/202612130001_initial_saas_core.sql</code>.
              </p>
              <p className="mt-0.5">
                3. Daftarkan UUID operator ke <code>public.platform_admins</code> lalu masuk melalui{' '}
                <Link href="/platform/login" className="font-bold text-sky-700 underline">
                  /platform/login
                </Link>
                .
              </p>
            </div>
          )}

          {retryHref && (
            <div className="mt-4">
              <Link
                href={retryHref}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Muat Ulang</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
