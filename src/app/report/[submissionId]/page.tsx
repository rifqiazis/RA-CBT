'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Award,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Clock,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  BookOpen,
  ArrowLeft,
  Lock,
  Share2,
  Download,
} from 'lucide-react';

import { Exam, StudentSubmission, StudentHistoryRecord } from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_SUBMISSIONS, STUDENT_HISTORY } from '@/lib/store';
import { generateStudentMotivation } from '@/lib/motivation';
import { KaTeXRenderer } from '@/components/KaTeXRenderer';
import { TopicBreakdown } from '@/components/TopicBreakdown';
import { ProgressChart } from '@/components/ProgressChart';

export default function StudentSmartReportPage() {
  const params = useParams();
  const router = useRouter();
  const submissionId = params?.submissionId as string;

  const [exam, setExam] = useState<Exam>(INITIAL_EXAMS[0]);
  const [submission, setSubmission] = useState<StudentSubmission | null>(null);
  const [activeTab, setActiveTab] = useState<'ringkasan' | 'pembahasan'>('ringkasan');
  const [expandedQuestion, setExpandedQuestion] = useState<string | null>(null);

  useEffect(() => {
    // 1. Try to fetch from local storage submissions
    const localAll = localStorage.getItem('cbt_all_submissions');
    let foundSub: StudentSubmission | undefined;

    if (localAll) {
      try {
        const subs: StudentSubmission[] = JSON.parse(localAll);
        foundSub = subs.find((s) => s.id === submissionId);
      } catch (e) {}
    }

    if (!foundSub) {
      // Fallback to initial mock submissions
      foundSub = INITIAL_SUBMISSIONS.find((s) => s.id === submissionId) || INITIAL_SUBMISSIONS[0];
    }

    setSubmission(foundSub);

    // Find matching exam package
    if (foundSub) {
      const savedPackages = localStorage.getItem('cbt_all_exam_packages');
      if (savedPackages) {
        try {
          const pkgs: Exam[] = JSON.parse(savedPackages);
          const found = pkgs.find((e) => e.id === foundSub?.examId);
          if (found) setExam(found);
        } catch (e) {}
      }
    }
  }, [submissionId]);

  const historyData: StudentHistoryRecord[] = useMemo(() => {
    if (!submission) return [];
    const studentId = submission.studentId;
    const baseHistory = STUDENT_HISTORY[studentId] || [
      {
        examId: 'ex-prev-01',
        examTitle: 'Kuis Diagnostik Bab 1',
        date: '2026-08-10',
        scorePercentage: Math.max(30, submission.scorePercentage - 15),
        passingScore: 75,
      },
      {
        examId: 'ex-prev-02',
        examTitle: 'Ulangan Harian Bab 2',
        date: '2026-08-18',
        scorePercentage: Math.max(40, submission.scorePercentage - 5),
        passingScore: 75,
      },
    ];

    // Append current exam if not already present
    if (!baseHistory.some((h) => h.examId === exam.id)) {
      return [
        ...baseHistory,
        {
          examId: exam.id,
          examTitle: exam.title,
          date: '2026-08-26',
          scorePercentage: submission.scorePercentage,
          passingScore: exam.passingScore,
        },
      ];
    }
    return baseHistory;
  }, [submission, exam]);

  if (!submission) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center">
          <div className="animate-spin w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="font-bold text-slate-700">Memuat Rapor Pintar...</p>
        </div>
      </div>
    );
  }

  // Gatekeeper: Is report released by teacher?
  if (!exam.settings.releaseReport) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-lg w-full text-center shadow-xl border border-slate-200 space-y-4">
          <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-800">
            Hasil Ujian Sedang Diverifikasi
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Terima kasih telah menyelesaikan ujian, <b>{submission.studentName}</b>! Lembar jawabanmu telah tersimpan aman di server RA-CBT. Bapak/Ibu guru sedang meninjau dan akan merilis nilai segera setelah sesi ujian selesai.
          </p>
          <div className="pt-2">
            <button
              onClick={() => router.push('/')}
              className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition"
            >
              Kembali ke Beranda
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Generate Personalized Pedagogical Motivational Feedback
  const motivation = generateStudentMotivation(
    submission.studentName,
    submission.scorePercentage,
    exam.passingScore,
    submission.topicScores,
    submission.violationCount
  );

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header Navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              const session = typeof window !== 'undefined' ? localStorage.getItem('cbt_auth_session') : null;
              if (session && session.includes('"role":"guru"')) {
                router.push('/teacher');
              } else {
                router.push('/student');
              }
            }}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold border border-slate-200 shadow-sm flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Menu Utama</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-full border border-emerald-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Rapor Pintar RA-CBT
            </span>
          </div>
        </div>

        {/* Hero Score Card */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-brand-950 text-white rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Student Info & Exam Title */}
            <div className="md:col-span-7 space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-semibold text-brand-200 border border-white/10">
                <BookOpen className="w-3.5 h-3.5" />
                {exam.title}
              </div>

              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                {submission.studentName}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {submission.studentId} • {submission.studentClass} • Dikumpulkan:{' '}
                {new Date(submission.submittedAt).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>

              {/* Badges Bar */}
              <div className="flex flex-wrap gap-2 pt-2">
                <div className="flex items-center gap-1.5 px-3 py-1 bg-white/10 rounded-xl text-xs text-slate-200 font-medium">
                  <Clock className="w-3.5 h-3.5 text-brand-300" />
                  <span>Durasi: {Math.round(submission.durationSpentSeconds / 60)} Menit</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-500/20 border border-emerald-400/30 rounded-xl text-xs text-emerald-300 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {submission.violationCount === 0
                      ? '100% Integritas Terjaga'
                      : `${submission.violationCount} Catatan Peringatan`}
                  </span>
                </div>
              </div>
            </div>

            {/* Score Ring / Pill */}
            <div className="md:col-span-5 flex flex-col items-center md:items-end justify-center">
              <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 text-center w-full max-w-xs shadow-inner space-y-2">
                <div className="text-xs uppercase tracking-widest text-slate-300 font-bold">
                  Nilai Akhir
                </div>
                <div className="text-5xl font-black tracking-tight text-white flex items-center justify-center gap-1">
                  <span>{submission.scorePercentage}</span>
                  <span className="text-xl text-slate-400 font-bold">/100</span>
                </div>
                <div className="pt-1">
                  <span
                    className={`inline-block px-4 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                      submission.isPassed
                        ? 'bg-emerald-400 text-emerald-950 shadow-md shadow-emerald-400/20'
                        : 'bg-rose-400 text-rose-950 shadow-md shadow-rose-400/20'
                    }`}
                  >
                    {submission.isPassed
                      ? `Lulus KKM (${exam.passingScore})`
                      : `Perlu Remedial (< ${exam.passingScore})`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Motivational Feedback & Pedagogical Review */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-brand-100 text-brand-700 rounded-xl">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-slate-800 text-base">
                {motivation.title}
              </h3>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full border ${motivation.badgeColor}`}
            >
              {motivation.badge}
            </span>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">
            {motivation.message}
          </p>

          <div className="p-4 bg-brand-50/70 rounded-2xl border border-brand-100 text-xs text-brand-900 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-brand-800">
              <TrendingUp className="w-4 h-4" />
              Rekomendasi Langkah Belajar:
            </p>
            <p className="leading-relaxed text-brand-800/90">{motivation.actionPlan}</p>
          </div>
        </div>

        {/* Tabs: Topic Breakdown & Progress vs Detailed Discussion */}
        <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
          <button
            onClick={() => setActiveTab('ringkasan')}
            className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'ringkasan'
                ? 'bg-slate-900 text-white shadow-md'
                : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Pemecahan Topik & Tren Kemajuan</span>
          </button>

          <button
            onClick={() => setActiveTab('pembahasan')}
            className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'pembahasan'
                ? 'bg-slate-900 text-white shadow-md'
                : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Tinjau Kesalahan & Pembahasan</span>
          </button>
        </div>

        {/* Tab 1: Topic Breakdown & Progress Tracker */}
        {activeTab === 'ringkasan' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Topic Breakdown */}
            <div className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-4">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  Penguasaan Berdasarkan Materi (Topic Breakdown)
                </h4>
                <p className="text-xs text-slate-500">
                  Dikelompokkan menurut capaian kompetensi dasar
                </p>
              </div>

              <TopicBreakdown topicScores={submission.topicScores} />
            </div>

            {/* Right: Learning Progress Tracker */}
            <div className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-4">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  Riwayat & Tren Perkembangan Belajar
                </h4>
                <p className="text-xs text-slate-500">
                  Membandingkan nilai ujian saat ini dengan asesmen sebelumnya
                </p>
              </div>

              <ProgressChart
                history={historyData}
                currentScore={submission.scorePercentage}
              />
            </div>
          </div>
        )}

        {/* Tab 2: Controlled Discussion / Review */}
        {activeTab === 'pembahasan' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h4 className="font-bold text-slate-800 text-base">
                  Pembahasan Soal & Tinjau Jawaban
                </h4>
                <p className="text-xs text-slate-500">
                  Pelajari konsep dan langkah penyelesaian untuk setiap butir soal
                </p>
              </div>
            </div>

            {!exam.settings.showDiscussion ? (
              <div className="p-8 bg-slate-50 rounded-2xl text-center space-y-3 border border-slate-200">
                <Lock className="w-8 h-8 text-slate-400 mx-auto" />
                <h5 className="font-bold text-slate-700">Pembahasan Sedang Dikunci oleh Guru</h5>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Untuk menjaga kerahasiaan soal antar sesi kelas, kunci jawaban dan pembahasan lengkap akan dibuka serentak oleh guru.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {exam.questions.map((q, idx) => {
                  const studentAns = submission.answers[q.id];
                  const isCorrect = studentAns?.selectedOptionId === q.correctOptionId;
                  const isExpanded = expandedQuestion === q.id || !isCorrect;

                  return (
                    <div
                      key={q.id}
                      className={`rounded-2xl border transition-all ${
                        isCorrect
                          ? 'border-slate-200 bg-slate-50/50'
                          : 'border-rose-200 bg-rose-50/30'
                      }`}
                    >
                      {/* Accordion Bar */}
                      <button
                        onClick={() =>
                          setExpandedQuestion(isExpanded ? null : q.id)
                        }
                        className="w-full p-4 flex items-center justify-between text-left gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs ${
                              isCorrect
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div>
                            <span className="text-xs font-bold text-slate-800">
                              {q.topic} • Bobot: {q.weight} Poin
                            </span>
                            <div className="text-xs text-slate-600 truncate max-w-md">
                              {q.prompt.slice(0, 60)}...
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                              isCorrect
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {isCorrect ? 'Jawaban Benar' : 'Jawaban Salah'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {/* Expanded Details */}
                      {isExpanded && (
                        <div className="p-4 pt-0 border-t border-slate-100/80 space-y-4 mt-2">
                          <div className="p-3 bg-white rounded-xl border border-slate-200 text-sm font-medium text-slate-800">
                            <KaTeXRenderer content={q.prompt} />
                          </div>

                          {/* Options */}
                          <div className="space-y-2">
                            {q.options.map((opt) => {
                              const isStudentPick =
                                studentAns?.selectedOptionId === opt.id;
                              const isKey = opt.id === q.correctOptionId;

                              let optStyle = 'border-slate-200 bg-white text-slate-700';
                              if (isKey) {
                                optStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold';
                              } else if (isStudentPick && !isCorrect) {
                                optStyle = 'border-rose-500 bg-rose-50 text-rose-900 font-semibold';
                              }

                              return (
                                <div
                                  key={opt.id}
                                  className={`p-3 rounded-xl border text-xs flex items-center justify-between ${optStyle}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold">{opt.id}.</span>
                                    <KaTeXRenderer content={opt.text} />
                                  </div>

                                  <div className="flex items-center gap-2">
                                    {isStudentPick && (
                                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold text-[10px]">
                                        PILIHANMU
                                      </span>
                                    )}
                                    {isKey && (
                                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                                        KUNCI
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Explanation Box */}
                          <div className="p-4 bg-brand-50/80 rounded-2xl border border-brand-200 text-xs space-y-1.5">
                            <div className="font-bold text-brand-900 flex items-center gap-1.5">
                              <BookOpen className="w-4 h-4 text-brand-700" />
                              <span>Langkah Pembahasan:</span>
                            </div>
                            <div className="text-slate-800 text-xs">
                              <KaTeXRenderer content={q.explanation} />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
