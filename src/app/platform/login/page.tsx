import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { sanitizePlatformRedirectPath } from '@/lib/supabase/proxy';
import { verifyPlatformAdmin } from '@/lib/platform/auth';
import { logoutPlatformAdminAction } from '@/app/platform/actions';
import { PlatformLoginForm } from '@/components/platform/PlatformLoginForm';

export const dynamic = 'force-dynamic';

interface PlatformLoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function PlatformLoginPage({ searchParams }: PlatformLoginPageProps) {
  const resolvedParams = await searchParams;
  const nextPath = sanitizePlatformRedirectPath(resolvedParams?.next);
  const envResult = tryGetSupabasePublicEnv();

  let unauthorizedSessionEmail: string | null = null;
  let verificationError: string | null = null;

  if (envResult.ok) {
    const supabase = await createClient();
    const verification = await verifyPlatformAdmin(supabase);

    if (verification.status === 'authorized') {
      redirect(nextPath);
    }

    if (verification.status === 'unauthorized') {
      unauthorizedSessionEmail = verification.email ?? verification.userId;
    }

    if (verification.status === 'error') {
      verificationError = verification.message;
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-100 p-4 text-slate-900 sm:p-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-sm font-black text-white">
            RA
          </div>
          <div>
            <p className="text-base font-black tracking-tight">RA-CBT</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
              Platform Console
            </p>
          </div>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Portal Sekolah</span>
        </Link>
      </header>

      <main className="mx-auto my-8 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[1.05fr_1fr]">
        <section className="flex flex-col justify-between bg-slate-950 p-7 text-white sm:p-9">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Super Admin Access</span>
            </div>
            <h1 className="mt-5 text-2xl font-black tracking-tight sm:text-3xl">
              RA-CBT SaaS Operations Console
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              Masuk dengan akun Supabase Auth yang telah terdaftar pada tabel{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sky-200">
                public.platform_admins
              </code>{' '}
              untuk mengelola tenant sekolah, langganan, dan audit platform.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 border-t border-white/10 pt-5 text-[11px] text-slate-300">
            <p className="font-bold text-white">Kontrol Keamanan Server</p>
            <p>• Verifikasi klaim JWT menggunakan Supabase SSR getClaims()</p>
            <p>• Pemeriksaan keanggotaan public.platform_admins di server</p>
            <p>• Row Level Security (RLS) aktif pada seluruh tabel database</p>
          </div>
        </section>

        <section className="p-7 sm:p-9">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-700">
              Autentikasi Operator
            </p>
            <h2 className="mt-1 text-xl font-black tracking-tight text-slate-950">
              Login Super Admin
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Hanya administrator platform yang diizinkan mengakses konsol ini.
            </p>
          </div>

          {!envResult.ok && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-extrabold">Konfigurasi Supabase Belum Aktif</p>
                <p className="mt-1 leading-relaxed text-amber-800">{envResult.reason}</p>
                <p className="mt-1.5 text-[11px] text-amber-700">
                  Lihat panduan di <code>docs/SUPABASE_SETUP.md</code> untuk mengatur{' '}
                  <code>.env.local</code>.
                </p>
              </div>
            </div>
          )}

          {verificationError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-extrabold">Kesalahan Verifikasi Database</p>
                <p className="mt-1 leading-relaxed text-rose-800">{verificationError}</p>
              </div>
            </div>
          )}

          {unauthorizedSessionEmail && (
            <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="font-extrabold">Sesi Non-Admin Terdeteksi</p>
              <p className="mt-1 leading-relaxed text-amber-800">
                Anda sedang masuk sebagai <strong>{unauthorizedSessionEmail}</strong>, namun akun
                ini tidak terdaftar di <code>public.platform_admins</code>.
              </p>
              <form action={logoutPlatformAdminAction} className="mt-3">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Keluar dari Sesi Saat Ini</span>
                </button>
              </form>
            </div>
          )}

          <PlatformLoginForm nextPath={nextPath} disabled={!envResult.ok} />
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl text-center text-[11px] text-slate-400">
        © {new Date().getFullYear()} RA-CBT · Platform Administration Console
      </footer>
    </div>
  );
}
