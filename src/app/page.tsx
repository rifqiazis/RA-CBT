'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  GraduationCap,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Lock,
  CheckCircle,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { loginStudentAsync, loginTeacherAsync, getAuthSession } from '@/lib/auth';
import { fetchFromCloudDatabase } from '@/lib/cloudDb';

export default function LandingLoginPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'murid' | 'guru'>('murid');

  // Student Login Fields (Strict - No prefill)
  const [nisn, setNisn] = useState('');
  const [pin, setPin] = useState('');

  // Teacher Login Fields (Strict - No prefill)
  const [usernameOrNip, setUsernameOrNip] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // If already logged in, automatically redirect, and pre-fetch cloud database in background
  useEffect(() => {
    const session = getAuthSession();
    if (session) {
      if (session.user.role === 'murid') {
        router.push('/student');
        return;
      } else if (session.user.role === 'guru' || session.user.role === 'admin') {
        router.push('/teacher');
        return;
      }
    }

    // Auto-sync fresh student and teacher roster from Cloud DB on any device opening the website
    fetchFromCloudDatabase().catch(() => {});
  }, [router]);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    const result = await loginStudentAsync(nisn, pin);
    if (result.success) {
      setSuccessMsg(result.message);
      setTimeout(() => {
        router.push('/student');
      }, 600);
    } else {
      setErrorMsg(result.message);
      setLoading(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    const result = await loginTeacherAsync(usernameOrNip, password);
    if (result.success) {
      setSuccessMsg(result.message);
      setTimeout(() => {
        router.push('/teacher');
      }, 600);
    } else {
      setErrorMsg(result.message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between p-4 sm:p-6 md:p-10">
      {/* Header */}
      <header className="max-w-md w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-brand-600 rounded-2xl flex items-center justify-center text-white font-black text-base shadow-lg shadow-brand-500/20">
            RA
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-1.5">
              RA-<span className="text-brand-600">CBT</span>
            </h1>
            <p className="text-xs text-slate-500">
              Platform Asesmen Ujian Sekolah Menengah
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full border border-emerald-200">
          Online
        </span>
      </header>

      {/* Main Login Portal Card */}
      <main className="max-w-md w-full mx-auto my-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-2xl space-y-6">
          {/* Hero Welcome Text */}
          <div className="text-center space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-full border border-brand-100">
              <Sparkles className="w-3 h-3" />
              Gerbang Masuk Ujian
            </span>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">
              Selamat Datang di RA-CBT
            </h2>
            <p className="text-xs text-slate-500">
              Silakan masukkan akun resmi Anda untuk memulai sesi ujian
            </p>
          </div>

          {/* Role Switcher Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('murid');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-3 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 ${
                activeTab === 'murid'
                  ? 'bg-white text-brand-700 shadow-md ring-1 ring-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-4 h-4 text-brand-600" />
              <span>Login Siswa</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('guru');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-3 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 ${
                activeTab === 'guru'
                  ? 'bg-white text-rose-700 shadow-md ring-1 ring-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <GraduationCap className="w-4 h-4 text-rose-600" />
              <span>Login Guru</span>
            </button>
          </div>

          {/* Form Login Siswa */}
          {activeTab === 'murid' && (
            <form onSubmit={handleStudentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nomor Induk Siswa Nasional (NISN)
                </label>
                <input
                  type="text"
                  required
                  value={nisn}
                  onChange={(e) => setNisn(e.target.value)}
                  placeholder="Masukkan 10 digit NISN Anda"
                  className="w-full text-sm font-medium px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  PIN Login Siswa
                </label>
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full text-sm font-mono tracking-widest px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 disabled:opacity-50 text-white font-bold rounded-2xl text-xs transition shadow-lg shadow-brand-500/25 flex items-center justify-center gap-2 group"
              >
                <span>{loading ? 'Memverifikasi...' : 'Masuk ke Ruang Ujian'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>
          )}

          {/* Form Login Guru */}
          {activeTab === 'guru' && (
            <form onSubmit={handleTeacherSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Username / NIP Pengajar
                </label>
                <input
                  type="text"
                  required
                  value={usernameOrNip}
                  onChange={(e) => setUsernameOrNip(e.target.value)}
                  placeholder="Masukkan Username atau NIP Guru"
                  className="w-full text-sm font-medium px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Kata Sandi
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full text-sm font-medium px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-2xl text-xs transition shadow-md flex items-center justify-center gap-2 group"
              >
                <span>{loading ? 'Memverifikasi...' : 'Masuk ke Panel Guru'}</span>
                <ArrowRight className="w-4 h-4 text-rose-400 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-slate-400 py-4">
        © 2026 RA-CBT • Platform Ujian & Asesmen Sekolah Tingkat Menengah
      </footer>
    </div>
  );
}
