'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  GraduationCap,
  Users,
  Lock,
  ArrowRight,
  Sparkles,
  KeyRound,
  CheckCircle,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import { loginStudent, loginTeacher, getStoredStudents } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const [roleTab, setRoleTab] = useState<'murid' | 'guru'>('murid');

  // Student Form State
  const [nisn, setNisn] = useState('0081234001');
  const [pin, setPin] = useState('1234');

  // Teacher Form State
  const [usernameOrNip, setUsernameOrNip] = useState('guru');
  const [password, setPassword] = useState('admin123');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const registeredStudents = getStoredStudents();

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    const result = loginStudent(nisn, pin);
    if (result.success) {
      setSuccessMsg(result.message);
      setTimeout(() => {
        router.push('/');
      }, 700);
    } else {
      setErrorMsg(result.message);
      setLoading(false);
    }
  };

  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    const result = loginTeacher(usernameOrNip, password);
    if (result.success) {
      setSuccessMsg(result.message);
      setTimeout(() => {
        router.push('/teacher');
      }, 700);
    } else {
      setErrorMsg(result.message);
      setLoading(false);
    }
  };

  const handleQuickStudentSelect = (selectedNisn: string) => {
    setNisn(selectedNisn);
    setPin('1234');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between p-4 sm:p-6 md:p-10">
      {/* Top Bar */}
      <header className="max-w-md w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 bg-brand-600 rounded-2xl flex items-center justify-center text-white font-extrabold shadow-md shadow-brand-500/20">
            RA
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 tracking-tight">
              RA-<span className="text-brand-600">CBT</span>
            </h1>
            <p className="text-[11px] text-slate-500">Portal Masuk Sistem Ujian</p>
          </div>
        </div>
      </header>

      {/* Main Login Box */}
      <main className="max-w-md w-full mx-auto my-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xl space-y-6">
          {/* Role Switcher Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setRoleTab('murid');
                setErrorMsg(null);
              }}
              className={`py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 ${
                roleTab === 'murid'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-4 h-4 text-brand-600" />
              <span>Login Murid</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleTab('guru');
                setErrorMsg(null);
              }}
              className={`py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 ${
                roleTab === 'guru'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <GraduationCap className="w-4 h-4 text-rose-600" />
              <span>Login Guru</span>
            </button>
          </div>

          {/* Student Login Form */}
          {roleTab === 'murid' && (
            <form onSubmit={handleStudentSubmit} className="space-y-4">
              <div className="text-center pb-1">
                <h2 className="text-xl font-extrabold text-slate-800">
                  Selamat Datang, Siswa! 👋
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Masukkan NISN dan PIN untuk mengakses ruang ujian
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nomor Induk Siswa Nasional (NISN)
                </label>
                <input
                  type="text"
                  required
                  value={nisn}
                  onChange={(e) => setNisn(e.target.value)}
                  placeholder="Contoh: 0081234001"
                  className="w-full text-sm font-medium px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  PIN / Kata Sandi (Default: 1234)
                </label>
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full text-sm font-medium px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none tracking-widest font-mono"
                />
              </div>

              {/* Quick Select for Demo Testing */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 mb-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-brand-600" />
                  <span>Pilih Siswa Terdaftar (Uji Coba Cepat):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {registeredStudents.slice(0, 4).map((stu) => (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => handleQuickStudentSelect(stu.nisn)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                        nisn === stu.nisn
                          ? 'bg-brand-600 text-white border-brand-700'
                          : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
                      }`}
                    >
                      {stu.name.split(' ')[0]} ({stu.className})
                    </button>
                  ))}
                </div>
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
                className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-bold rounded-2xl text-xs transition shadow-md shadow-brand-500/25 flex items-center justify-center gap-2"
              >
                <span>{loading ? 'Memverifikasi...' : 'Masuk ke Ruang Ujian'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Teacher Login Form */}
          {roleTab === 'guru' && (
            <form onSubmit={handleTeacherSubmit} className="space-y-4">
              <div className="text-center pb-1">
                <h2 className="text-xl font-extrabold text-slate-800">
                  Portal Pengajar & Admin 🎓
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Masuk untuk mengelola paket soal dan data siswa
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Username / NIP Pengajar
                </label>
                <input
                  type="text"
                  required
                  value={usernameOrNip}
                  onChange={(e) => setUsernameOrNip(e.target.value)}
                  placeholder="Contoh: guru atau admin"
                  className="w-full text-sm font-medium px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Kata Sandi (Default: admin123)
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

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-[11px] text-slate-600 space-y-1">
                <p className="font-bold text-slate-700">Akun Pengajar Bawaan Sistem:</p>
                <p>• Username: <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono">guru</code> (Password: <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono">admin123</code>)</p>
                <p>• Username: <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono">admin</code> (Password: <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono">admin123</code>)</p>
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
                className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-2xl text-xs transition shadow-md flex items-center justify-center gap-2"
              >
                <span>{loading ? 'Memverifikasi...' : 'Masuk Panel Guru'}</span>
                <ArrowRight className="w-4 h-4 text-rose-400" />
              </button>
            </form>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-slate-400 py-4">
        © 2026 RA-CBT • Platform Ujian Sekolah Tingkat Menengah
      </footer>
    </div>
  );
}
