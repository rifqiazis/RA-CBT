'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  GraduationCap,
  ShieldCheck,
  BarChart3,
  FileSpreadsheet,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Lock,
  Sparkles,
  Users,
  Award,
  LogOut,
  Layers,
  KeyRound,
  FileText,
} from 'lucide-react';
import { INITIAL_EXAMS } from '@/lib/store';
import { Exam, StudentUser } from '@/lib/types';
import { getAuthSession, logout } from '@/lib/auth';

export default function HomePage() {
  const router = useRouter();

  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [selectedExamId, setSelectedExamId] = useState<string>(INITIAL_EXAMS[0].id);
  const [enteredToken, setEnteredToken] = useState<string>('');
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Student auth state
  const [currentUser, setCurrentUser] = useState<StudentUser | null>(null);

  useEffect(() => {
    // Load packages from storage if available
    const savedExams = localStorage.getItem('cbt_all_exam_packages');
    if (savedExams) {
      try {
        const parsed = JSON.parse(savedExams);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setExams(parsed);
          setSelectedExamId(parsed[0].id);
        }
      } catch (e) {}
    }

    // Check auth session
    const session = getAuthSession();
    if (session && session.user.role === 'murid') {
      setCurrentUser(session.user as StudentUser);
    }
  }, []);

  const activeExam = exams.find((e) => e.id === selectedExamId) || exams[0];

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    setTokenError(null);

    // If student is not logged in, redirect to login
    if (!currentUser) {
      router.push('/login');
      return;
    }

    // Token check
    if (activeExam.token && enteredToken.trim().toUpperCase() !== activeExam.token.toUpperCase()) {
      setTokenError(`Token ujian tidak valid. (Gunakan: ${activeExam.token})`);
      return;
    }

    // Save session for CBT room
    localStorage.setItem(
      'cbt_student_session',
      JSON.stringify({
        studentName: currentUser.name,
        studentId: currentUser.nisn,
        studentClass: currentUser.className,
        examId: activeExam.id,
      })
    );

    // Save current active exam
    localStorage.setItem('cbt_active_exam', JSON.stringify(activeExam));

    router.push(`/exam/${activeExam.id}`);
  };

  const handleLogout = () => {
    logout();
    setCurrentUser(null);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6 md:p-10 max-w-6xl mx-auto">
      {/* Top Navigation */}
      <header className="flex items-center justify-between py-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-gradient-to-tr from-brand-600 to-brand-400 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-brand-500/20 font-black text-base">
            RA
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              RA-<span className="text-brand-600">CBT</span>
              <span className="text-[11px] font-bold px-2 py-0.5 bg-brand-100 text-brand-800 rounded-full border border-brand-200">
                Sistem Ujian Sekolah
              </span>
            </h1>
            <p className="text-xs text-slate-500">
              Computer-Based Test & Evaluasi Psikometrik Terpadu
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {currentUser ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-xs font-bold text-slate-700 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-sm">
                👤 {currentUser.name} ({currentUser.className})
              </span>
              <button
                onClick={handleLogout}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => router.push('/login')}
              className="px-4 py-2 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-2xl text-xs font-bold transition border border-brand-200 flex items-center gap-1.5"
            >
              <Users className="w-4 h-4" />
              <span>Login Siswa</span>
            </button>
          )}

          <button
            onClick={() => router.push('/teacher')}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-2"
          >
            <GraduationCap className="w-4 h-4 text-brand-400" />
            <span>Panel Guru</span>
          </button>
        </div>
      </header>

      {/* Main Hero Content */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 my-8 items-center">
        {/* Left: Exam Entry Box */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full border border-emerald-200">
              <Sparkles className="w-3.5 h-3.5" />
              RA-CBT • Asesmen Terpercaya & Ramah Siswa
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
              Ujian Tenang, Penilaian Adil, & Rapor Pintar.
            </h2>
            <p className="text-slate-600 text-sm leading-relaxed">
              Platform evaluasi belajar dengan keamanan anti-curang bertingkat, pengacakan soal ber-seed, rendering formula matematika KaTeX jernih, dan analisis psikometrik otomatis.
            </p>
          </div>

          {/* Exam Launch Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-brand-50 text-brand-600 rounded-xl">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Masuk Ruang Asesmen</h3>
                  <p className="text-xs text-slate-500">Pilih paket ujian dan masukkan token</p>
                </div>
              </div>
              <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-bold border border-amber-200">
                {activeExam.durationMinutes} Menit
              </span>
            </div>

            <form onSubmit={handleStartExam} className="space-y-4">
              {/* Select Exam Package */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Pilih Paket Ujian Tersedia ({exams.length} Paket)
                </label>
                <select
                  value={selectedExamId}
                  onChange={(e) => {
                    setSelectedExamId(e.target.value);
                    setTokenError(null);
                  }}
                  className="w-full text-sm font-bold px-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      [{ex.packageCode}] {ex.title} ({ex.questions.length} Soal)
                    </option>
                  ))}
                </select>
              </div>

              {/* Student Status Indicator */}
              {currentUser ? (
                <div className="p-4 bg-emerald-50/80 rounded-2xl border border-emerald-200 flex items-center justify-between">
                  <div className="text-xs">
                    <p className="font-bold text-emerald-950">
                      Siswa Terautentikasi: {currentUser.name}
                    </p>
                    <p className="text-emerald-700">
                      NISN: {currentUser.nisn} • Kelas: {currentUser.className}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 bg-emerald-600 text-white rounded-xl text-[10px] font-bold">
                    Siap Ujian
                  </span>
                </div>
              ) : (
                <div className="p-4 bg-brand-50 rounded-2xl border border-brand-200 flex items-center justify-between">
                  <div className="text-xs">
                    <p className="font-bold text-brand-900">Belum Masuk Akun Siswa</p>
                    <p className="text-brand-700">
                      Silakan login menggunakan NISN & PIN sebelum memulai
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push('/login')}
                    className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                  >
                    Login Sekarang
                  </button>
                </div>
              )}

              {/* Token Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Token Ujian (Diberikan oleh Guru)</span>
                  <span className="text-slate-400 font-normal normal-case">
                    Token aktif: <code className="font-mono font-bold text-brand-600">{activeExam.token || 'RACBT8'}</code>
                  </span>
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
                  <input
                    type="text"
                    required
                    value={enteredToken}
                    onChange={(e) => setEnteredToken(e.target.value)}
                    placeholder={`Masukkan token ${activeExam.token || 'RACBT8'}`}
                    className="w-full text-sm font-mono font-bold uppercase pl-11 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none tracking-wider"
                  />
                </div>
              </div>

              {tokenError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl">
                  {tokenError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-4 bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 text-white font-bold rounded-2xl shadow-lg shadow-brand-500/25 transition-all flex items-center justify-center gap-2 group text-sm"
              >
                <span>Mulai Ujian Sekarang</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>
          </div>
        </div>

        {/* Right: Feature Highlights & New Features Banner */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Fitur Unggulan RA-CBT
              </h4>
              <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-full font-bold text-[10px]">
                v2.0 Lengkap
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">Upload Soal via PDF</p>
                  <p className="text-slate-500">
                    Ekstraksi naskah soal PDF otomatis ke bank soal tanpa perlu ketik ulang.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">Multi-Paket Soal & Token</p>
                  <p className="text-slate-500">
                    Kelola banyak paket asesmen mata pelajaran lengkap dengan token ujian.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="p-2 bg-brand-100 text-brand-700 rounded-xl shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">Manajemen Siswa & Login Mandiri</p>
                  <p className="text-slate-500">
                    Daftar siswa terlindungi PIN, impor CSV massal, dan proteksi akun.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-800">Analisis Psikometrik & Sheets Sync</p>
                  <p className="text-slate-500">
                    Indeks kesukaran (P), daya beda (D), peringatan pengecoh, dan sync Google Sheets.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Demo Links */}
          <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-brand-400">
              Navigasi Cepat Guru
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => router.push('/teacher/packages')}
                className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-left font-semibold transition"
              >
                📚 Manajemen Paket Soal
              </button>
              <button
                onClick={() => router.push('/teacher/students')}
                className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-left font-semibold transition"
              >
                👥 Manajemen Data Siswa
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 border-t border-slate-200 text-center text-xs text-slate-500 flex flex-col sm:flex-row justify-between items-center gap-2">
        <p>© 2026 RA-CBT. Platform Asesmen Ujian Sekolah Tingkat Menengah.</p>
        <p className="font-medium text-slate-600">
          Kinerja Lintas Perangkat • Ringan & Responsif di macOS / Web
        </p>
      </footer>
    </div>
  );
}
