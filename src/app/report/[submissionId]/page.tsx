'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { Exam, StudentSubmission } from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_SUBMISSIONS } from '@/lib/store';
import { generateStudentMotivation } from '@/lib/motivation';
import { KaTeXRenderer } from '@/components/KaTeXRenderer';
import { QuestionAssetRenderer } from '@/components/QuestionAssetRenderer';
import { TopicBreakdown } from '@/components/TopicBreakdown';
import { StatusBadge } from '@/components/ui';

export default function StudentSmartReportPage() {
  const params = useParams();
  const router = useRouter();
  const submissionId = String(params?.submissionId ?? '');

  const [exam, setExam] = useState<Exam>(INITIAL_EXAMS[0]);
  const [submission, setSubmission] = useState<StudentSubmission | null>(null);
  const [activeTab, setActiveTab] = useState<'ringkasan' | 'pembahasan'>(
    'ringkasan'
  );
  const [expandedQuestion, setExpandedQuestion] = useState<string | null>(null);

  useEffect(() => {
    const localAll = localStorage.getItem('cbt_all_submissions');
    let foundSub: StudentSubmission | undefined;

    if (localAll) {
      try {
        const subs: StudentSubmission[] = JSON.parse(localAll);
        foundSub = subs.find((s) => s.id === submissionId);
      } catch {}
    }

    if (!foundSub) {
      foundSub =
        INITIAL_SUBMISSIONS.find((s) => s.id === submissionId) ||
        INITIAL_SUBMISSIONS[0];
    }

    setSubmission(foundSub);

    if (foundSub) {
      const savedPackages = localStorage.getItem('cbt_all_exam_packages');
      if (savedPackages) {
        try {
          const pkgs: Exam[] = JSON.parse(savedPackages);
          const found = pkgs.find((e) => e.id === foundSub?.examId);
          if (found) setExam(found);
        } catch {}
      }
    }
  }, [submissionId]);

  const handleExit = () => {
    const raw =
      typeof window !== 'undefined'
        ? localStorage.getItem('cbt_auth_session')
        : null;
    if (raw && (raw.includes('"role":"guru"') || raw.includes('"role":"school_admin"') || raw.includes('"role":"admin"'))) {
      router.push('/teacher');
    } else {
      router.push('/student');
    }
  };

  if (!submission) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-xs font-bold text-slate-600 shadow-sm">
          Memuat Rapor Pintar...
        </div>
      </div>
    );
  }

  if (!exam.settings.releaseReport) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <main className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-9">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-black text-slate-950 sm:text-2xl">
            Hasil Ujian Sedang Diverifikasi
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
            Terima kasih, <strong>{submission.studentName}</strong>. Lembar jawaban Anda telah
            tersimpan dan dinilai di server RA-CBT. Guru pengampu akan merilis Rapor Pintar setelah
            seluruh sesi kelas selesai.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={handleExit}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-950 px-5 py-3 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              Kembali ke Menu Utama
            </button>
          </div>
        </main>
      </div>
    );
  }

  const motivation = generateStudentMotivation(
    submission.studentName,
    submission.scorePercentage,
    exam.passingScore,
    submission.topicScores,
    submission.violationCount
  );

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali</span>
          </button>

          <StatusBadge
            label={
              submission.submissionSource === 'offline_synced'
                ? 'Rapor Pintar · Offline Synced'
                : 'Rapor Pintar · Server Verified'
            }
            tone="success"
            dot
          />
        </header>

        {/* Hero Score Card */}
        <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 p-6 text-white shadow-lg sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className="space-y-3 md:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-sky-200">
                <BookOpen className="h-3.5 w-3.5" />
                <span className="truncate">{exam.title}</span>
              </div>

              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                {submission.studentName}
              </h1>
              <p className="text-xs text-slate-300 sm:text-sm">
                NISN {submission.studentId} · Kelas {submission.studentClass} · Dikumpulkan{' '}
                {new Date(submission.submittedAt).toLocaleString('id-ID')}
              </p>

              <div className="flex flex-wrap gap-2 pt-1 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 font-medium text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-sky-300" />
                  Durasi {Math.max(1, Math.round(submission.durationSpentSeconds / 60))} Menit
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 font-medium text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {submission.violationCount === 0
                    ? 'Integritas Terjaga (0 Pelanggaran)'
                    : `${submission.violationCount} Catatan Peringatan`}
                </span>
              </div>
            </div>

            <div className="flex justify-center md:col-span-5 md:justify-end">
              <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-white/5 p-5 text-center">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-300">
                  Nilai Akhir Server
                </p>
                <p className="mt-2 text-5xl font-black tracking-tight text-white">
                  {submission.scorePercentage}
                  <span className="text-xl font-bold text-slate-400">/100</span>
                </p>
                <div className="mt-3">
                  <span
                    className={`inline-block rounded-full px-3.5 py-1 text-xs font-black uppercase tracking-wider ${
                      submission.isPassed
                        ? 'bg-emerald-400 text-emerald-950'
                        : 'bg-rose-400 text-rose-950'
                    }`}
                  >
                    {submission.isPassed
                      ? `Tuntas KKM (${exam.passingScore})`
                      : `Remedial (< ${exam.passingScore})`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Motivational Feedback */}
        <section className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                {motivation.title}
              </h2>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-bold ${motivation.badgeColor}`}>
              {motivation.badge}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
            {motivation.message}
          </p>

          <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4 text-xs text-sky-950">
            <p className="flex items-center gap-1.5 font-extrabold text-sky-900">
              <TrendingUp className="h-4 w-4" />
              <span>Rekomendasi Langkah Belajar:</span>
            </p>
            <p className="mt-1 leading-relaxed text-sky-900/90">{motivation.actionPlan}</p>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('ringkasan')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'ringkasan'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Capaian per Topik</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pembahasan')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'pembahasan'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Tinjau Pembahasan</span>
          </button>
        </div>

        {activeTab === 'ringkasan' ? (
          <section className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7">
            <div>
              <h3 className="text-base font-black text-slate-950">
                Penguasaan Kompetensi Dasar (Topic Breakdown)
              </h3>
              <p className="text-xs text-slate-500">
                Persentase ketuntasan belajar pada setiap topik soal yang diujikan.
              </p>
            </div>
            <TopicBreakdown topicScores={submission.topicScores} />
          </section>
        ) : (
          <section className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7">
            <div>
              <h3 className="text-base font-black text-slate-950">
                Tinjauan Jawaban &amp; Langkah Pembahasan
              </h3>
              <p className="text-xs text-slate-500">
                Evaluasi konsep pada masing-masing butir soal.
              </p>
            </div>

            {!exam.settings.showDiscussion ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
                <Lock className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-3 text-sm font-extrabold text-slate-800">
                  Pembahasan Sedang Dikunci oleh Guru
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                  Demi menjaga kerahasiaan soal antar sesi kelas, pembahasan baru dibuka serentak
                  setelah diizinkan oleh guru.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {exam.questions.map((q, idx) => {
                  const studentAns = submission.answers[q.id];
                  const isCorrect =
                    studentAns?.selectedOptionId === q.correctOptionId;
                  const isExpanded = expandedQuestion === q.id || !isCorrect;

                  return (
                    <article
                      key={q.id}
                      className={`rounded-2xl border ${
                        isCorrect
                          ? 'border-slate-200 bg-slate-50/40'
                          : 'border-rose-200 bg-rose-50/30'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedQuestion(isExpanded ? null : q.id)
                        }
                        className="flex min-h-[52px] w-full items-center justify-between gap-3 p-4 text-left"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                              isCorrect
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900">
                              {q.topic} · {q.weight} Poin
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {q.prompt}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <StatusBadge
                            label={isCorrect ? 'Benar' : 'Perlu Evaluasi'}
                            tone={isCorrect ? 'success' : 'danger'}
                          />
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="space-y-4 border-t border-slate-200/70 p-4">
                          <QuestionAssetRenderer
                            assets={q.assets}
                            legacyImageUrl={q.imageUrl}
                          />
                          <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs font-medium text-slate-900 sm:text-sm">
                            <KaTeXRenderer content={q.prompt} />
                          </div>

                          <div className="space-y-2">
                            {q.options.map((opt) => {
                              const isPick =
                                studentAns?.selectedOptionId === opt.id;
                              const isKey = opt.id === q.correctOptionId;
                              let cls = 'border-slate-200 bg-white text-slate-700';
                              if (isKey) {
                                cls = 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950';
                              } else if (isPick && !isCorrect) {
                                cls = 'border-rose-500 bg-rose-50 font-semibold text-rose-950';
                              }

                              return (
                                <div
                                  key={opt.id}
                                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${cls}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-black">{opt.id}.</span>
                                    <KaTeXRenderer content={opt.text} />
                                  </div>
                                  <div className="flex gap-1.5">
                                    {isPick && (
                                      <span className="rounded bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-white">
                                        Pilihanmu
                                      </span>
                                    )}
                                    {isKey && (
                                      <span className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                        Kunci
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs">
                            <p className="font-extrabold text-sky-950">
                              Langkah Penyelesaian:
                            </p>
                            <div className="mt-1 text-slate-800">
                              <KaTeXRenderer content={q.explanation} />
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
