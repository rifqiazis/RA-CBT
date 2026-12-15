import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { verifyPlatformAdmin } from '@/lib/platform/auth';
import { logoutPlatformAdminAction } from '@/app/platform/actions';

export const dynamic = 'force-dynamic';

export default async function PlatformUnauthorizedPage() {
  const envResult = tryGetSupabasePublicEnv();
  if (!envResult.ok) {
    redirect('/platform/login');
  }

  const supabase = await createClient();
  const verification = await verifyPlatformAdmin(supabase);

  if (verification.status === 'unauthenticated') {
    redirect('/platform/login');
  }

  if (verification.status === 'authorized') {
    redirect('/platform');
  }

  const userIdentifier =
    verification.status === 'unauthorized'
      ? verification.email ?? verification.userId
      : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
      <main className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>

        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-rose-600">
          403 · Unauthorized Access
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
          Akses Konsol Platform Ditolak
        </h1>
        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          Akun Anda{userIdentifier ? <> (<strong>{userIdentifier}</strong>)</> : null} berhasil
          terautentikasi melalui Supabase Auth, tetapi tidak terdaftar sebagai operator pada tabel{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
            public.platform_admins
          </code>
          .
        </p>

        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[11px] leading-relaxed text-slate-600">
          Akun Admin Sekolah, Guru, Pengawas, maupun Siswa hanya dapat mengakses workspace sekolah
          masing-masing dan tidak diizinkan membuka administrasi lintas sekolah.
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <form action={logoutPlatformAdminAction} className="flex-1">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar &amp; Ganti Akun</span>
            </button>
          </form>

          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Ke Portal Sekolah</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
