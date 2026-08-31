'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Clock,
  Award,
  KeyRound,
  ArrowRight,
  LogOut,
  Sparkles,
  CheckCircle2,
  FileText,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Lock,
  RotateCcw,
  CheckCircle,
} from 'lucide-react';
import { Exam, StudentUser, StudentSubmission } from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_SUBMISSIONS } from '@/lib/store';
import { getAuthSession, logout } from '@/lib/auth';
import { fetchFromCloudDatabase } from '@/lib/cloudDb';

export default function StudentExamSelectionPage() {
  const router = useRouter();

  const [student, setStudent] = useState<StudentUser | null>(null);
  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);
  const [selectedExamId, setSelectedExamId] = useState<string>(INITIAL_EXAMS[0].id);
  const [enteredToken, setEnteredToken] = useState<string>('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = async () => {
    // Try to pull fresh state from Cloud Database first
    const cloudData = await fetchFromCloudDatabase();
    if (cloudData && cloudData.exams && cloudData.exams.length > 0) {
      setExams(cloudData.exams);
      setSelectedExamId(cloudData.exams[0].id);
      if (cloudData.submissions) {
        setSubmissions(cloudData.submissions);
      }
    } else {
      const savedExams = localStorage.getItem('cbt_all_exam_packages');
      if (savedExams) {
        try {
          const parsed: Exam[] = JSON.parse(savedExams);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setExams(parsed);
            setSelectedExamId(parsed[0].id);
          }
        } catch (e) {}
      }

      const savedSubs = localStorage.getItem('cbt_all_submissions');
      if (savedSubs) {
        try {
          const parsed: StudentSubmission[] = JSON.parse(savedSubs);
          if (Array.isArray(parsed)) {
            setSubmissions(parsed);
          }
        } catch (e) {}
      }
    }
  };

  useEffect(() => {
    // Check if student is authenticated
    const session = getAuthSession();
    if (!session || session.user.role !== 'murid') {
      router.push('/');
      return;
    }

    const currentStudent = session.user as StudentUser;
    setStudent(currentStudent);
    loadData();
  }, [router]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const activeExam = exams.find((e) => e.id === selectedExamId) || exams[0];

  // Calculate attempts for active exam and other packages
  const getExamAttempts = (examId: string) => {
    if (!student) return [];
    return submissions.filter(
      (s) =>
        (s.studentId.trim().toLowerCase() === student.nisn.trim().toLowerCase() ||
          s.studentName.trim().toLowerCase() === student.name.trim().toLowerCase()) &&
        s.examId === examId
    );
  };

  const activeExamAttempts = getExamAttempts(activeExam.id);
  const maxAttemptsForActive = activeExam.settings?.maxAttempts || 2;
  const isAttemptsLimitReached = activeExamAttempts.length >= maxAttemptsForActive;

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    setTokenError(null);

    if (!student) {
      router.push('/');
      return;
    }

    // Strict 2-Attempt limit verification
    const currentAttempts = getExamAttempts(activeExam.id);
    const maxLimit = activeExam.settings?.maxAttempts || 2;
    if (currentAttempts.length >= maxLimit) {
      setTokenError(
        `Batas pengerjaan terpenuhi! Anda telah menggunakan ${currentAttempts.length}/${maxLimit} kesempatan untuk paket soal ini.`
      );
      return;
    }

    // Check token if required
    if (activeExam.token && enteredToken.trim().toUpperCase() !== activeExam.token.toUpperCase()) {
      setTokenError(`Token ujian tidak sesuai. (Token: ${activeExam.token})`);
      return;
    }

    // Save session for CBT room
    localStorage.setItem(
      'cbt_student_session',
      JSON.stringify({
        studentName: student.name,
        studentId: student.nisn,
        studentClass: student.className,
        examId: activeExam.id,
      })
    );

    // Save current active exam
    localStorage.setItem('cbt_active_exam', JSON.stringify(activeExam));

    router.push(`/exam/${activeExam.id}`);
  };

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  if (!student) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="p-6 bg-white rounded-3xl shadow-xl text-center">
          <div className="animate-spin w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="font-bold text-slate-700 text-sm">Memuat Menu Ujian...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header Bar */}
        <header className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/90 shadow-md flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-tr from-brand-600 to-brand-400 rounded-2xl flex items-center justify-center text-white font-black text-lg shadow-md shadow-brand-500/20">
              RA
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-black text-slate-900 text-base sm:text-lg">
                  {student.name}
                </h2>
                <span className="px-2.5 py-0.5 bg-brand-100 text-brand-800 text-[11px] font-bold rounded-full border border-brand-200">
                  {student.className}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                NISN: <span className="font-mono font-bold text-slate-700">{student.nisn}</span> • Portal Siswa RA-CBT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition flex items-center gap-1.5"
              title="Perbarui Paket Soal Terbaru dari Guru"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-brand-600' : ''}`} />
              <span className="hidden sm:inline">Segarkan Data</span>
            </button>

            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar Akun</span>
            </button>
          </div>
        </header>

        {/* Main Content: Exam Selection Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 7 Cols: Selected Package & Launch Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xl space-y-6">
            <div className="space-y-1 pb-3 border-b border-slate-100">
              <span className="text-[11px] font-bold text-brand-600 uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Langkah 1: Pilih Paket & Konfirmasi Token
              </span>
              <h3 className="text-xl font-black text-slate-900">
                Menu Pilihan Paket Soal Ujian
              </h3>
              <p className="text-xs text-slate-500">
                Setiap akun siswa memiliki maksimal <b>2 kesempatan</b> untuk mengerjakan satu paket soal
              </p>
            </div>

            <form onSubmit={handleStartExam} className="space-y-5">
              {/* Package Radio Cards */}
              <div className="space-y-3">
                {exams.map((pkg) => {
                  const isSelected = pkg.id === selectedExamId;
                  const pkgAttempts = getExamAttempts(pkg.id);
                  const maxLimit = pkg.settings?.maxAttempts || 2;
                  const isPkgLocked = pkgAttempts.length >= maxLimit;

                  return (
                    <div
                      key={pkg.id}
                      onClick={() => {
                        setSelectedExamId(pkg.id);
                        setTokenError(null);
                      }}
                      className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                        isPkgLocked
                          ? 'border-rose-200 bg-rose-50/40 opacity-90'
                          : isSelected
                          ? 'border-brand-600 bg-brand-50/70 shadow-sm ring-2 ring-brand-400/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0 ${
                              isPkgLocked
                                ? 'border-rose-400 bg-rose-100 text-rose-700'
                                : isSelected
                                ? 'border-brand-600 bg-brand-600'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isPkgLocked ? (
                              <Lock className="w-3 h-3 text-rose-700" />
                            ) : (
                              isSelected && <div className="w-2 h-2 rounded-full bg-white" />
                            )}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 bg-slate-900 text-white font-mono font-bold text-[10px] rounded-md">
                                {pkg.packageCode}
                              </span>
                              <span className="text-xs font-bold text-slate-700">
                                {pkg.subject}
                              </span>

                              {/* Attempt Counter Badge */}
                              {isPkgLocked ? (
                                <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 font-bold text-[10px] rounded-md flex items-center gap-1">
                                  <Lock className="w-3 h-3" />
                                  <span>Terkunci ({pkgAttempts.length}/{maxLimit} Selesai)</span>
                                </span>
                              ) : pkgAttempts.length > 0 ? (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-200 font-bold text-[10px] rounded-md flex items-center gap-1">
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{pkgAttempts.length}/{maxLimit} Kesempatan Digunakan (Sisa {maxLimit - pkgAttempts.length}x)</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] rounded-md flex items-center gap-1">
                                  <CheckCircle className="w-3 h-3" />
                                  <span>{pkgAttempts.length}/{maxLimit} (Tersedia 2 Kesempatan)</span>
                                </span>
                              )}
                            </div>

                            <h4 className="font-extrabold text-slate-900 text-sm mt-1">
                              {pkg.title}
                            </h4>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {pkg.grade} • {pkg.questions.length} Butir Soal • KKM {pkg.passingScore}
                              {pkgAttempts.length > 0 && (
                                <span className="text-slate-700 font-semibold ml-2">
                                  • Skor Terbaik: {Math.max(...pkgAttempts.map((s) => s.scorePercentage))}/100
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-bold border border-amber-200 shrink-0">
                          {pkg.durationMinutes} Menit
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Locked Warning or Token Input Box */}
              {isAttemptsLimitReached ? (
                <div className="p-4 bg-rose-50 rounded-2xl border-2 border-rose-200 text-rose-900 space-y-2">
                  <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-rose-800">
                    <Lock className="w-4 h-4 text-rose-600" />
                    <span>Batas Pengerjaan Maksimal Tercapai (2/2 Kali)</span>
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    Akun Anda telah menyelesaikan paket soal <b>[{activeExam.packageCode}]</b> sebanyak <b>2 kali</b>. Untuk menjaga keadilan asesmen, paket soal ini tidak dapat dikerjakan kembali oleh akun Anda.
                  </p>
                  <div className="p-2.5 bg-white/80 rounded-xl border border-rose-200 text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Skor Tertinggi yang Diraih:</span>
                    <span className="text-rose-700 text-sm font-black">
                      {Math.max(...activeExamAttempts.map((s) => s.scorePercentage))}/100
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-brand-600" />
                      Masukkan Token Ujian
                    </span>
                    <span className="text-[11px] text-slate-400 font-normal normal-case">
                      Token aktif: <code className="font-mono font-bold text-brand-600">{activeExam.token || 'RACBT8'}</code>
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={enteredToken}
                    onChange={(e) => setEnteredToken(e.target.value)}
                    placeholder={`Contoh: ${activeExam.token || 'RACBT8'}`}
                    className="w-full p-3.5 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold uppercase tracking-widest focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              )}

              {tokenError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{tokenError}</span>
                </div>
              )}

              {/* Submit / Launch Button */}
              <button
                type="submit"
                disabled={isAttemptsLimitReached}
                className={`w-full py-4 font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 group text-sm ${
                  isAttemptsLimitReached
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                    : 'bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 text-white shadow-brand-500/25'
                }`}
              >
                {isAttemptsLimitReached ? (
                  <>
                    <Lock className="w-4 h-4 text-slate-500" />
                    <span>Paket Soal Terkunci (Limit 2x Habis)</span>
                  </>
                ) : (
                  <>
                    <span>
                      Mulai Mengerjakan ({activeExamAttempts.length === 0 ? 'Kesempatan ke-1' : 'Kesempatan ke-2 / Terakhir'})
                    </span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Right 5 Cols: Exam Instructions & Security Pledge */}
          <div className="lg:col-span-5 space-y-4">
            {/* Rules & Lockdown Info */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-md space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-800 text-sm">
                    Petunjuk Pengerjaan Ujian
                  </h4>
                  <p className="text-[11px] text-slate-500">Tata tertib selama asesmen berlangsung</p>
                </div>
              </div>

              <ul className="text-xs text-slate-600 space-y-3 leading-relaxed">
                <li className="flex items-start gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>Setiap paket soal hanya dapat dikerjakan maksimal <b>2 kali kesempatan</b>.</span>
                </li>
                <li className="flex items-start gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>Ujian wajib dikerjakan dalam mode <b>Layar Penuh (Fullscreen)</b>.</span>
                </li>
                <li className="flex items-start gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>Sistem mendeteksi <b>perpindahan tab</b> dan mencatatnya sebagai pelanggaran.</span>
                </li>
                <li className="flex items-start gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">4</span>
                  <span>Setiap jawaban tersimpan <b>otomatis</b> seketika saat diklik.</span>
                </li>
              </ul>

              {/* Integrity Pledge */}
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950">
                  <p className="font-bold">Pakta Integritas Kejujuran</p>
                  <p className="text-emerald-800 mt-0.5 leading-relaxed">
                    Kerjakan secara mandiri dan jujur untuk hasil asesmen yang berkah dan optimal.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
