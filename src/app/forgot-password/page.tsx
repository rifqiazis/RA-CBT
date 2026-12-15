'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/client';

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') === 'student' ? 'student' : 'staff';

  const [mode, setMode] = useState<'student' | 'staff'>(initialRole);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setErrorMsg('Masukkan alamat email resmi akun staf atau operator Anda.');
      return;
    }

    const env = tryGetSupabasePublicEnv();
    if (!env.ok) {
      setErrorMsg(
        'Layanan email pemulihan Supabase Auth belum dikonfigurasi pada environment ini. Hubungi Administrator Sekolah atau Operator Platform untuk mereset kata sandi.'
      );
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/login`;
      const { error } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo,
      });

      if (error) {
        setErrorMsg('Permintaan pemulihan tidak dapat diproses saat ini. Coba beberapa saat lagi.');
      } else {
        setSent(true);
      }
    } catch {
      setErrorMsg('Gagal menghubungi layanan autentikasi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 p-4 text-slate-900 sm:p-8">
      <header className="mx-auto flex w-full max-w-lg items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-xs font-black text-white">
            RA
          </div>
          <span className="text-sm font-black tracking-tight text-slate-950">
            RA-CBT <span className="text-sky-600">School</span>
          </span>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Login</span>
        </Link>
      </header>

      <main className="mx-auto my-6 w-full max-w-lg rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
          <KeyRound aria-hidden="true" className="h-5 w-5" />
        </div>

        <h1 className="mt-4 text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          Pemulihan Akses Akun
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Pilih jenis akun Anda untuk melihat prosedur pemulihan kata sandi atau PIN ujian.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('staff');
              setErrorMsg(null);
            }}
            className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-bold transition ${
              mode === 'staff'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Guru / Proktor / Admin
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('student');
              setErrorMsg(null);
            }}
            className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-bold transition ${
              mode === 'student'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Akun Siswa (PIN)
          </button>
        </div>

        {mode === 'student' ? (
          <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
              <div>
                <p className="font-extrabold text-slate-900">
                  Pemulihan PIN Siswa Dikelola oleh Sekolah
                </p>
                <p className="mt-1 text-slate-600">
                  Demi menjaga keamanan ruang ujian dan mencegah pengambilalihan akun peserta,
                  reset PIN siswa tidak dilakukan secara publik.
                </p>
              </div>
            </div>
            <ol className="list-inside list-decimal space-y-1.5 text-slate-600">
              <li>Hubungi Pengawas Ujian (Proktor) di ruang ujian atau Wali Kelas Anda.</li>
              <li>Tunjukkan kartu peserta ujian atau identitas siswa yang sah.</li>
              <li>
                Admin Sekolah atau Guru berwenang akan menerbitkan PIN sementara baru melalui menu
                Manajemen Siswa.
              </li>
            </ol>
          </div>
        ) : sent ? (
          <div
            role="status"
            className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-extrabold">Permintaan Pemulihan Dikirim</p>
                <p className="mt-1 leading-relaxed text-emerald-800">
                  Jika alamat email tersebut terdaftar pada Supabase Auth sekolah Anda, tautan
                  pengaturan ulang kata sandi telah dikirimkan ke kotak masuk Anda.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleResetSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="recovery-email"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-600"
              >
                Email Akun Terdaftar
              </label>
              <div className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-slate-900 focus-within:bg-white">
                <Mail aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="recovery-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@sekolah.sch.id"
                  className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mengirim Tautan Pemulihan...</span>
                </>
              ) : (
                <span>Kirim Tautan Reset Kata Sandi</span>
              )}
            </button>
          </form>
        )}
      </main>

      <footer className="text-center text-xs text-slate-400">
        © {new Date().getFullYear()} RA-CBT School · Keamanan Identitas Multi-Tenant
      </footer>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ForgotPasswordContent />
    </Suspense>
  );
}
