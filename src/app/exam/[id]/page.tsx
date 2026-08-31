'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Clock,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  CheckCircle,
  AlertTriangle,
  Send,
  Sparkles,
  LayoutGrid,
  Maximize2,
} from 'lucide-react';
import confetti from 'canvas-confetti';

import { Exam, Question, StudentAnswer, ViolationLog, StudentSubmission } from '@/lib/types';
import { INITIAL_EXAMS } from '@/lib/store';
import { getShuffledExamForStudent, enterFullscreen } from '@/lib/security';
import { recalculateSubmission } from '@/lib/analytics';
import { recordStudentSubmissionToCloud } from '@/lib/cloudDb';
import { KaTeXRenderer } from '@/components/KaTeXRenderer';
import { QuestionPalette } from '@/components/QuestionPalette';
import { SecurityLockdown } from '@/components/SecurityLockdown';

export default function ExamRoomPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params?.id as string;

  // Student Session
  const [student, setStudent] = useState<{
    studentName: string;
    studentId: string;
    studentClass: string;
  } | null>(null);

  const [exam, setExam] = useState<Exam>(INITIAL_EXAMS[0]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, StudentAnswer>>({});
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(INITIAL_EXAMS[0].durationMinutes * 60);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [autoSavedIndicator, setAutoSavedIndicator] = useState(false);

  // Violations tracking
  const [violationCount, setViolationCount] = useState<number>(0);
  const [violationLogs, setViolationLogs] = useState<ViolationLog[]>([]);

  // Load student & exam data
  useEffect(() => {
    const rawStudent = localStorage.getItem('cbt_student_session');
    if (rawStudent) {
      try {
        setStudent(JSON.parse(rawStudent));
      } catch (e) {
        setStudent({
          studentName: 'Siswa Percobaan',
          studentId: '0081234001',
          studentClass: 'VIII-A',
        });
      }
    } else {
      setStudent({
        studentName: 'Siswa Percobaan',
        studentId: '0081234001',
        studentClass: 'VIII-A',
      });
    }

    // Find exam by ID from packages
    let targetExam = INITIAL_EXAMS.find((e) => e.id === examId) || INITIAL_EXAMS[0];
    const savedPackages = localStorage.getItem('cbt_all_exam_packages');
    if (savedPackages) {
      try {
        const pkgs: Exam[] = JSON.parse(savedPackages);
        const found = pkgs.find((e) => e.id === examId);
        if (found) targetExam = found;
      } catch (e) {}
    }

    // Verify attempt limits (max 2 attempts per student per exam)
    const savedSubs = localStorage.getItem('cbt_all_submissions');
    if (savedSubs && rawStudent) {
      try {
        const studentObj = JSON.parse(rawStudent);
        const allSubs: StudentSubmission[] = JSON.parse(savedSubs);
        const myAttempts = allSubs.filter(
          (s) =>
            (s.studentId.trim().toLowerCase() === studentObj.studentId?.trim().toLowerCase() ||
              s.studentName.trim().toLowerCase() === studentObj.studentName?.trim().toLowerCase()) &&
            s.examId === examId
        );
        const maxLimit = targetExam.settings?.maxAttempts || 2;
        if (myAttempts.length >= maxLimit) {
          alert(
            `Akses Ditolak: Anda telah menggunakan ${myAttempts.length}/${maxLimit} kesempatan pengerjaan untuk paket soal ini.`
          );
          router.push('/student');
          return;
        }
      } catch (e) {}
    }

    setExam(targetExam);
    setSecondsRemaining(targetExam.durationMinutes * 60);

    // Load any existing active answers from localStorage
    const savedAnswers = localStorage.getItem(`cbt_answers_${examId}`);
    if (savedAnswers) {
      try {
        setAnswers(JSON.parse(savedAnswers));
      } catch (e) {}
    }
  }, [examId, router]);

  // Seeded Shuffled Questions per Student
  const { shuffledQuestions } = useMemo(() => {
    const sId = student?.studentId || 'default-student';
    return getShuffledExamForStudent(
      exam.questions,
      sId,
      exam.id,
      exam.settings.shuffleQuestions,
      exam.settings.shuffleOptions
    );
  }, [exam, student]);

  const currentQuestion: Question | undefined = shuffledQuestions[currentIndex];

  // Timer effect
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleFinalSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Handle Option Selection with Auto-Save
  const handleSelectOption = (optionId: string) => {
    if (!currentQuestion) return;

    const currentAnswer = answers[currentQuestion.id] || {
      questionId: currentQuestion.id,
      selectedOptionId: null,
      isDoubt: false,
      answeredAt: new Date().toISOString(),
    };

    const updatedAnswers = {
      ...answers,
      [currentQuestion.id]: {
        ...currentAnswer,
        selectedOptionId: optionId,
        answeredAt: new Date().toISOString(),
      },
    };

    setAnswers(updatedAnswers);
    localStorage.setItem(`cbt_answers_${examId}`, JSON.stringify(updatedAnswers));

    // Show quick auto-save pulse
    setAutoSavedIndicator(true);
    setTimeout(() => setAutoSavedIndicator(false), 800);
  };

  // Toggle "Ragu-ragu"
  const handleToggleDoubt = () => {
    if (!currentQuestion) return;

    const currentAnswer = answers[currentQuestion.id] || {
      questionId: currentQuestion.id,
      selectedOptionId: null,
      isDoubt: false,
      answeredAt: new Date().toISOString(),
    };

    const updatedAnswers = {
      ...answers,
      [currentQuestion.id]: {
        ...currentAnswer,
        isDoubt: !currentAnswer.isDoubt,
      },
    };

    setAnswers(updatedAnswers);
    localStorage.setItem(`cbt_answers_${examId}`, JSON.stringify(updatedAnswers));
  };

  // Record Violation
  const handleViolation = useCallback((log: ViolationLog) => {
    setViolationCount((prev) => prev + 1);
    setViolationLogs((prev) => [...prev, log]);
  }, []);

  // Final Submit Handler
  const handleFinalSubmit = async (isAuto: boolean = false) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const submissionId = `sub-${Date.now()}`;
    const startedAt = new Date(Date.now() - (exam.durationMinutes * 60 - secondsRemaining) * 1000).toISOString();
    const submittedAt = new Date().toISOString();
    const durationSpentSeconds = exam.durationMinutes * 60 - secondsRemaining;

    const rawSubmission: StudentSubmission = {
      id: submissionId,
      examId: exam.id,
      studentId: student?.studentId || 'NISN-UNKNOWN',
      studentName: student?.studentName || 'Anonim',
      studentClass: student?.studentClass || 'VIII',
      startedAt,
      submittedAt,
      durationSpentSeconds,
      answers,
      totalScore: 0,
      maxPossibleScore: 0,
      scorePercentage: 0,
      isPassed: false,
      violationCount,
      violationLogs,
      topicScores: {},
    };

    // Calculate score using dynamic scoring engine
    const scoredSubmission = recalculateSubmission(rawSubmission, exam);

    // Stream submission directly to Google Cloud Database & API
    try {
      await recordStudentSubmissionToCloud(scoredSubmission);
      fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scoredSubmission),
      }).catch(() => {});
    } catch (e) {
      console.warn('Could not sync submission to cloud:', e);
    }

    // Persist in localStorage
    const existingSubmissions = JSON.parse(
      localStorage.getItem('cbt_all_submissions') || '[]'
    );
    const updatedSubmissions = [
      scoredSubmission,
      ...existingSubmissions.filter((s: StudentSubmission) => s.id !== scoredSubmission.id),
    ];
    localStorage.setItem('cbt_all_submissions', JSON.stringify(updatedSubmissions));
    localStorage.setItem('cbt_latest_submission', JSON.stringify(scoredSubmission));

    // Clear exam progress cache
    localStorage.removeItem(`cbt_answers_${examId}`);

    // Trigger celebration confetti
    try {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
      });
    } catch (e) {}

    // Navigate to post-exam / Smart Report screen
    setTimeout(() => {
      router.push(`/report/${submissionId}`);
    }, 1200);
  };

  // Format countdown string mm:ss
  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const answeredCount = shuffledQuestions.filter(
    (q) => answers[q.id]?.selectedOptionId && !answers[q.id]?.isDoubt
  ).length;
  const doubtCount = shuffledQuestions.filter(
    (q) => answers[q.id]?.selectedOptionId && answers[q.id]?.isDoubt
  ).length;
  const unansweredCount = shuffledQuestions.length - answeredCount - doubtCount;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between">
      {/* Lockdown Anti-Cheat Enforcer */}
      <SecurityLockdown
        enabled={exam.settings.strictLockdown}
        maxViolations={exam.settings.maxViolationCount}
        onViolation={handleViolation}
        onAutoSubmit={() => handleFinalSubmit(true)}
        violationCount={violationCount}
      />

      {/* Top Floating App Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm px-4 sm:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-brand-600 rounded-xl flex items-center justify-center text-white font-black text-xs shadow-md shadow-brand-500/20">
            RA
          </div>
          <div>
            <h2 className="font-bold text-slate-800 text-xs sm:text-sm truncate max-w-[200px] sm:max-w-md">
              {exam.title}
            </h2>
            <p className="text-[11px] text-slate-500">
              {student?.studentName} ({student?.studentClass}) • Paket: {exam.packageCode}
            </p>
          </div>
        </div>

        {/* Timer & Palette Button */}
        <div className="flex items-center gap-3">
          {/* Auto-save notification pill */}
          <div
            className={`transition-opacity duration-300 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 flex items-center gap-1 hidden sm:flex ${
              autoSavedIndicator ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <CheckCircle className="w-3 h-3 text-emerald-600" />
            Tersimpan
          </div>

          {/* Countdown Pill */}
          <div
            className={`px-3.5 py-1.5 rounded-2xl font-mono text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm border ${
              secondsRemaining < 300
                ? 'bg-rose-50 border-rose-300 text-rose-600 animate-pulse'
                : 'bg-slate-900 border-slate-800 text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatTimer(secondsRemaining)}</span>
          </div>

          {/* Question Palette Toggle */}
          <button
            onClick={() => setIsPaletteOpen(!isPaletteOpen)}
            className="p-2 sm:px-3.5 sm:py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold rounded-2xl text-xs transition border border-brand-200 flex items-center gap-1.5"
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Daftar Soal</span>
          </button>
        </div>
      </header>

      {/* Main Examination Workspace */}
      <main className="max-w-5xl w-full mx-auto p-4 sm:p-6 md:p-8 flex-1 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left / Center: Question Box */}
        <div className="md:col-span-8 lg:col-span-8 space-y-5">
          {currentQuestion ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-6">
              {/* Question Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="px-3.5 py-1.5 bg-slate-900 text-white font-extrabold text-sm rounded-xl">
                    Soal No. {currentIndex + 1}
                  </span>
                  <span className="px-2.5 py-1 bg-brand-50 text-brand-700 font-bold text-xs rounded-lg border border-brand-100">
                    {currentQuestion.topic}
                  </span>
                </div>

                <span className="text-xs font-semibold text-slate-500">
                  Bobot: {currentQuestion.weight} Poin
                </span>
              </div>

              {/* Question Text / KaTeX Formula */}
              <div className="text-base text-slate-800 font-medium leading-relaxed">
                <KaTeXRenderer content={currentQuestion.prompt} />
              </div>

              {/* Optional Image */}
              {currentQuestion.imageUrl && (
                <div className="rounded-2xl overflow-hidden border border-slate-200 max-h-72 flex justify-center bg-slate-50 p-2">
                  <img
                    src={currentQuestion.imageUrl}
                    alt="Ilustrasi Soal"
                    className="max-h-64 object-contain rounded-xl"
                  />
                </div>
              )}

              {/* Options List */}
              <div className="space-y-3 pt-2">
                {currentQuestion.options.map((opt) => {
                  const isSelected =
                    answers[currentQuestion.id]?.selectedOptionId === opt.id;

                  return (
                    <button
                      key={opt.id}
                      onClick={() => handleSelectOption(opt.id)}
                      className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-center gap-3.5 group ${
                        isSelected
                          ? 'border-brand-600 bg-brand-50/70 shadow-sm ring-2 ring-brand-400/30'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60 bg-white'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm transition-colors shrink-0 ${
                          isSelected
                            ? 'bg-brand-600 text-white'
                            : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200'
                        }`}
                      >
                        {opt.id}
                      </div>

                      <div className="text-sm font-medium text-slate-800 flex-1">
                        <KaTeXRenderer content={opt.text} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Question Footer: Doubt Toggle */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={handleToggleDoubt}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 border ${
                    answers[currentQuestion.id]?.isDoubt
                      ? 'bg-amber-400 text-amber-950 border-amber-500 shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>
                    {answers[currentQuestion.id]?.isDoubt
                      ? 'Ditandai Ragu-Ragu'
                      : 'Tandai Ragu-Ragu'}
                  </span>
                </button>

                <p className="text-xs text-slate-400">
                  {currentIndex + 1} dari {shuffledQuestions.length} Soal
                </p>
              </div>
            </div>
          ) : (
            <div className="p-8 bg-white rounded-3xl text-center">Memuat butir soal...</div>
          )}

          {/* Navigation Controls */}
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              className="px-5 py-3 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold rounded-2xl text-xs transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            {currentIndex < shuffledQuestions.length - 1 ? (
              <button
                onClick={() =>
                  setCurrentIndex((prev) =>
                    Math.min(shuffledQuestions.length - 1, prev + 1)
                  )
                }
                className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-2xl text-xs transition shadow-md flex items-center gap-1.5"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => setSubmitModalOpen(true)}
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-xs transition shadow-lg shadow-emerald-600/25 flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>Kumpulkan Ujian</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Question Palette Drawer */}
        <div className="md:col-span-4 lg:col-span-4 space-y-4">
          <QuestionPalette
            questions={shuffledQuestions}
            currentIndex={currentIndex}
            answers={answers}
            onSelectIndex={(idx) => setCurrentIndex(idx)}
            isOpen={true}
          />

          <button
            onClick={() => setSubmitModalOpen(true)}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white font-bold rounded-2xl shadow-md text-xs transition flex items-center justify-center gap-2"
          >
            <CheckCircle className="w-4 h-4" />
            <span>Selesai & Kumpulkan Jawaban</span>
          </button>
        </div>
      </main>

      {/* Submit Confirmation Modal */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 space-y-5 animate-slide-up text-center">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-xl font-bold text-slate-800">
                Kumpulkan Lembar Ujian?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Periksa kembali ringkasan pengerjaan sebelum mengirim
              </p>
            </div>

            {/* Stats Summary */}
            <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100 text-xs">
              <div className="p-2 bg-emerald-50 text-emerald-800 rounded-xl font-bold">
                <div className="text-base">{answeredCount}</div>
                <div>Dijawab</div>
              </div>
              <div className="p-2 bg-amber-50 text-amber-800 rounded-xl font-bold">
                <div className="text-base">{doubtCount}</div>
                <div>Ragu-ragu</div>
              </div>
              <div className="p-2 bg-slate-200/70 text-slate-700 rounded-xl font-bold">
                <div className="text-base">{unansweredCount}</div>
                <div>Kosong</div>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl flex items-start gap-2 text-left">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Masih ada <b>{unansweredCount} nomor</b> yang belum dijawab. Yakin ingin mengumpulkan sekarang?
                </span>
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setSubmitModalOpen(false)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
              >
                Cek Lagi
              </button>
              <button
                onClick={() => {
                  setSubmitModalOpen(false);
                  handleFinalSubmit(false);
                }}
                disabled={isSubmitting}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-md flex items-center justify-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Mengirim...' : 'Ya, Kumpulkan'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
