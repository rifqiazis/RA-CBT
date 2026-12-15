'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  HelpCircle,
  LayoutGrid,
  RefreshCw,
  Send,
  Wifi,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type {
  Exam,
  StudentAnswer,
  StudentSafeOfflinePackage,
  StudentSafeQuestion,
  StudentSubmission,
  ViolationLog,
} from '@/lib/types';
import { INITIAL_EXAMS } from '@/lib/store';
import { getShuffledExamForStudent } from '@/lib/security';
import { recalculateSubmission } from '@/lib/analytics';
import { recordStudentSubmissionToCloud } from '@/lib/cloudDb';
import {
  getOfflineAssetsForExam,
  type StoredOfflineActiveAttempt,
} from '@/lib/offline/indexedDb';
import { verifyLocalPackageReadyToStart } from '@/lib/offline/packageManager';
import {
  enqueueLocalSubmissionForSync,
  persistOfflineAttemptProgress,
  startOrResumeOfflineAttempt,
  synchronizePendingOfflineQueue,
} from '@/lib/offline/syncEngine';
import { KaTeXRenderer } from '@/components/KaTeXRenderer';
import { QuestionAssetRenderer } from '@/components/QuestionAssetRenderer';
import { QuestionPalette } from '@/components/QuestionPalette';
import { SecurityLockdown } from '@/components/SecurityLockdown';
import { Modal, StatusBadge } from '@/components/ui';

function stripToStudentSafeQuestions(exam: Exam): StudentSafeQuestion[] {
  return exam.questions.map((q) => ({
    id: q.id,
    number: q.number,
    topic: q.topic,
    difficulty: q.difficulty,
    weight: q.weight,
    prompt: q.prompt,
    imageUrl: q.imageUrl,
    assets: q.assets ?? [],
    options: q.options.map((o) => ({
      id: o.id,
      text: o.text,
      assetIds: o.assetIds,
    })),
  }));
}

function ExamRoomInner() {
  const params = useParams();
  const router = useRouter();
  const examId = String(params?.id ?? '');

  const [student, setStudent] = useState<{
    studentName: string;
    studentId: string;
    studentClass: string;
    schoolId?: string;
  } | null>(null);

  const [examHeader, setExamHeader] = useState<{
    id: string;
    packageCode: string;
    title: string;
    subject: string;
    durationMinutes: number;
    passingScore: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    strictLockdown: boolean;
    maxViolationCount: number;
    maxAttempts: number;
  }>({
    id: INITIAL_EXAMS[0].id,
    packageCode: INITIAL_EXAMS[0].packageCode,
    title: INITIAL_EXAMS[0].title,
    subject: INITIAL_EXAMS[0].subject,
    durationMinutes: INITIAL_EXAMS[0].durationMinutes,
    passingScore: INITIAL_EXAMS[0].passingScore,
    shuffleQuestions: true,
    shuffleOptions: true,
    strictLockdown: true,
    maxViolationCount: 3,
    maxAttempts: 2,
  });

  // Strictly student-safe questions in memory (ZERO correctOptionId / explanation!)
  const [safeQuestions, setSafeQuestions] = useState<StudentSafeQuestion[]>(() =>
    stripToStudentSafeQuestions(INITIAL_EXAMS[0])
  );
  const [offlinePackage, setOfflinePackage] =
    useState<StudentSafeOfflinePackage | null>(null);
  const [offlineAttempt, setOfflineAttempt] =
    useState<StoredOfflineActiveAttempt | null>(null);
  const [offlineBlobUrls, setOfflineBlobUrls] = useState<Record<string, string>>({});

  const [isOnline, setIsOnline] = useState(true);
  const [bootStatus, setBootStatus] = useState<
    'loading' | 'ready' | 'blocked' | 'submitted_pending_sync'
  >('loading');
  const [blockError, setBlockError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, StudentAnswer>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savePulse, setSavePulse] = useState(false);

  const [violationCount, setViolationCount] = useState(0);
  const [violationLogs, setViolationLogs] = useState<ViolationLog[]>([]);

  const elapsedRef = useRef(0);
  elapsedRef.current = elapsedSeconds;

  // Track online/offline state
  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load exam from IndexedDB offline package first (if prepared), otherwise online/cached student-safe projection
  useEffect(() => {
    let cancelled = false;
    const createdObjectUrls: string[] = [];

    const boot = async () => {
      let currentStudent = {
        studentName: 'Peserta Ujian',
        studentId: '0081234001',
        studentClass: 'VIII-A',
      };

      const rawStudent = localStorage.getItem('cbt_student_session');
      if (rawStudent) {
        try {
          currentStudent = JSON.parse(rawStudent);
        } catch {}
      }

      if (!cancelled) setStudent(currentStudent);

      // 1. Check attempt limit before allowing start
      let targetLegacyExam =
        INITIAL_EXAMS.find((e) => e.id === examId) || INITIAL_EXAMS[0];
      const savedPackages = localStorage.getItem('cbt_all_exam_packages');
      if (savedPackages) {
        try {
          const pkgs: Exam[] = JSON.parse(savedPackages);
          const found = pkgs.find((e) => e.id === examId);
          if (found) targetLegacyExam = found;
        } catch {}
      }

      const savedSubs = localStorage.getItem('cbt_all_submissions');
      if (savedSubs) {
        try {
          const allSubs: StudentSubmission[] = JSON.parse(savedSubs);
          const myAttempts = allSubs.filter(
            (s) =>
              (s.studentId.trim().toLowerCase() ===
                currentStudent.studentId?.trim().toLowerCase() ||
                s.studentName.trim().toLowerCase() ===
                  currentStudent.studentName?.trim().toLowerCase()) &&
              s.examId === examId
          );
          const maxLimit = targetLegacyExam.settings?.maxAttempts || 2;
          if (myAttempts.length >= maxLimit) {
            if (!cancelled) {
              setBlockError(
                `Akses Ditolak: Anda telah menggunakan seluruh kesempatan pengerjaan (${myAttempts.length}/${maxLimit}) untuk paket soal ini.`
              );
              setBootStatus('blocked');
            }
            return;
          }
        } catch {}
      }

      // 2. Try loading verified IndexedDB Offline Package & local image blobs
      try {
        const offlineVerify = await verifyLocalPackageReadyToStart({
          studentId: currentStudent.studentId,
          examId,
        });

        if (offlineVerify.ok) {
          const pkg = offlineVerify.pkg;
          const storedAssets = await getOfflineAssetsForExam(examId);
          const blobUrlMap: Record<string, string> = {};
          for (const assetRec of storedAssets) {
            const copy = new Uint8Array(assetRec.bytes.byteLength);
            copy.set(assetRec.bytes);
            const blob = new Blob([copy.buffer], { type: assetRec.mimeType });
            const objUrl = URL.createObjectURL(blob);
            createdObjectUrls.push(objUrl);
            blobUrlMap[assetRec.assetId] = objUrl;
          }

          const activeAtt = await startOrResumeOfflineAttempt({ pkg });

          if (!cancelled) {
            setOfflinePackage(pkg);
            setOfflineAttempt(activeAtt);
            setOfflineBlobUrls(blobUrlMap);
            setExamHeader({
              id: pkg.examId,
              packageCode: pkg.packageCode,
              title: pkg.title,
              subject: pkg.subject,
              durationMinutes: pkg.durationMinutes,
              passingScore: pkg.passingScore,
              shuffleQuestions: pkg.settings.shuffleQuestions,
              shuffleOptions: pkg.settings.shuffleOptions,
              strictLockdown: pkg.settings.strictLockdown,
              maxViolationCount: pkg.settings.maxViolationCount,
              maxAttempts: pkg.settings.maxAttempts,
            });
            setSafeQuestions(pkg.questions);
            setAnswers(activeAtt.answers);
            setCurrentIndex(activeAtt.currentIndex);
            setElapsedSeconds(activeAtt.accumulatedElapsedSeconds);
            setViolationCount(activeAtt.violationCount);
            setViolationLogs(activeAtt.violationLogs);
            setBootStatus('ready');
          }
          return;
        }

        // If offline and package verification failed (missing image or expired lease), block honestly!
        if (
          typeof navigator !== 'undefined' &&
          !navigator.onLine &&
          !offlineVerify.ok
        ) {
          if (!cancelled) {
            setBlockError(offlineVerify.error);
            setBootStatus('blocked');
          }
          return;
        }
      } catch {
        // Fallback to online student-safe API / local recovery
      }

      // 3. Online Mode: fetch student-safe DTO from /api/exams?id=... (never contains answer keys)
      let loadedQuestions = stripToStudentSafeQuestions(targetLegacyExam);
      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const apiRes = await fetch(`/api/exams?id=${encodeURIComponent(examId)}`);
          const apiJson = await apiRes.json();
          if (apiRes.ok && apiJson.success && apiJson.data?.questions) {
            loadedQuestions = apiJson.data.questions as StudentSafeQuestion[];
          }
        } catch {}
      }

      if (!cancelled) {
        setExamHeader({
          id: targetLegacyExam.id,
          packageCode: targetLegacyExam.packageCode,
          title: targetLegacyExam.title,
          subject: targetLegacyExam.subject,
          durationMinutes: targetLegacyExam.durationMinutes,
          passingScore: targetLegacyExam.passingScore,
          shuffleQuestions: targetLegacyExam.settings.shuffleQuestions,
          shuffleOptions: targetLegacyExam.settings.shuffleOptions,
          strictLockdown: targetLegacyExam.settings.strictLockdown,
          maxViolationCount: targetLegacyExam.settings.maxViolationCount,
          maxAttempts: targetLegacyExam.settings.maxAttempts ?? 2,
        });
        setSafeQuestions(loadedQuestions);

        const savedAns = localStorage.getItem(`cbt_answers_${examId}`);
        if (savedAns) {
          try {
            setAnswers(JSON.parse(savedAns));
          } catch {}
        }
        const savedElapsed = localStorage.getItem(`cbt_elapsed_${examId}`);
        if (savedElapsed) {
          const parsedEl = Number.parseInt(savedElapsed, 10);
          if (Number.isFinite(parsedEl) && parsedEl >= 0) {
            setElapsedSeconds(parsedEl);
          }
        }

        setBootStatus('ready');
      }
    };

    boot();

    return () => {
      cancelled = true;
      createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [examId]);

  const { shuffledQuestions } = useMemo(() => {
    const sId = student?.studentId || 'default-student';
    return getShuffledExamForStudent(
      safeQuestions,
      sId,
      examHeader.id,
      examHeader.shuffleQuestions,
      examHeader.shuffleOptions
    );
  }, [safeQuestions, student, examHeader]);

  const currentQuestion: StudentSafeQuestion | undefined =
    shuffledQuestions[currentIndex];
  const totalSeconds = examHeader.durationMinutes * 60;
  const secondsRemaining = Math.max(0, totalSeconds - elapsedSeconds);

  // Persist helper (IndexedDB + localStorage recovery mirror)
  const persistProgress = useCallback(
    async (
      nextAnswers: Record<string, StudentAnswer>,
      nextIndex: number,
      nextElapsed: number,
      nextViolations: number,
      nextViolationLogs: ViolationLog[]
    ) => {
      localStorage.setItem(`cbt_answers_${examId}`, JSON.stringify(nextAnswers));
      localStorage.setItem(`cbt_elapsed_${examId}`, String(nextElapsed));

      if (student && offlinePackage) {
        await persistOfflineAttemptProgress({
          studentId: student.studentId,
          examId: examHeader.id,
          answers: nextAnswers,
          currentIndex: nextIndex,
          accumulatedElapsedSeconds: nextElapsed,
          violationCount: nextViolations,
          violationLogs: nextViolationLogs,
        }).catch(() => {});
      }
    },
    [examId, student, offlinePackage, examHeader.id]
  );

  const handleFinalSubmit = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const durationSpent = Math.max(1, elapsedRef.current);

    // Path A: Offline-prepared package -> enqueue into IndexedDB sync_queue & attempt immediate server sync if online
    if (offlinePackage && offlineAttempt) {
      await enqueueLocalSubmissionForSync({
        pkg: offlinePackage,
        attempt: offlineAttempt,
        answers,
        monotonicDurationSeconds: durationSpent,
        violationCount,
        violationLogs,
      });

      localStorage.removeItem(`cbt_answers_${examId}`);
      localStorage.removeItem(`cbt_elapsed_${examId}`);

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const syncRes = await synchronizePendingOfflineQueue({
          studentId: offlinePackage.lease.studentId,
        });
        if (syncRes.submissions[0]) {
          try {
            confetti({ particleCount: 80, spread: 65, origin: { y: 0.6 } });
          } catch {}
          router.push(`/report/${syncRes.submissions[0].id}`);
          return;
        }
      }

      // Offline or temporarily unreachable: show local submission confirmation!
      setIsSubmitting(false);
      setBootStatus('submitted_pending_sync');
      return;
    }

    // Path B: Online / legacy direct submission with server grading fallback
    const submissionId = `sub-${Date.now()}`;
    const startedAt = new Date(Date.now() - durationSpent * 1000).toISOString();
    const submittedAt = new Date().toISOString();

    const rawSubmission: StudentSubmission = {
      id: submissionId,
      examId: examHeader.id,
      studentId: student?.studentId || 'NISN-UNKNOWN',
      studentName: student?.studentName || 'Peserta',
      studentClass: student?.studentClass || 'VIII',
      idempotencyKey: `idem_online_${examHeader.id}_${student?.studentId ?? 'anon'}_${Date.now()}`,
      startedAt,
      submittedAt,
      durationSpentSeconds: durationSpent,
      answers,
      totalScore: 0,
      maxPossibleScore: 0,
      scorePercentage: 0,
      isPassed: false,
      violationCount,
      violationLogs,
      topicScores: {},
    };

    let finalScored: StudentSubmission | null = null;

    if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        const res = await fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rawSubmission),
        });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          finalScored = json.data as StudentSubmission;
        }
      } catch {}
    }

    if (!finalScored) {
      // Fallback for legacy custom cloud-synced packages
      let fallbackExam =
        INITIAL_EXAMS.find((e) => e.id === examHeader.id) || INITIAL_EXAMS[0];
      const savedPkgs = localStorage.getItem('cbt_all_exam_packages');
      if (savedPkgs) {
        try {
          const parsed: Exam[] = JSON.parse(savedPkgs);
          const match = parsed.find((e) => e.id === examHeader.id);
          if (match) fallbackExam = match;
        } catch {}
      }
      finalScored = recalculateSubmission(rawSubmission, fallbackExam);
    }

    recordStudentSubmissionToCloud(finalScored).catch(() => {});

    const existingSubmissions: StudentSubmission[] = JSON.parse(
      localStorage.getItem('cbt_all_submissions') || '[]'
    );
    const updatedSubmissions = [
      finalScored,
      ...existingSubmissions.filter((s) => s.id !== finalScored!.id),
    ];
    localStorage.setItem('cbt_all_submissions', JSON.stringify(updatedSubmissions));
    localStorage.setItem('cbt_latest_submission', JSON.stringify(finalScored));
    localStorage.removeItem(`cbt_answers_${examId}`);
    localStorage.removeItem(`cbt_elapsed_${examId}`);

    try {
      confetti({ particleCount: 80, spread: 65, origin: { y: 0.6 } });
    } catch {}

    router.push(`/report/${finalScored.id}`);
  }, [
    isSubmitting,
    offlinePackage,
    offlineAttempt,
    answers,
    violationCount,
    violationLogs,
    examId,
    router,
    examHeader.id,
    student,
  ]);

  // 1-second monotonic exam timer with periodic local checkpointing
  useEffect(() => {
    if (bootStatus !== 'ready') return;

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next >= totalSeconds) {
          clearInterval(timer);
          handleFinalSubmit();
          return totalSeconds;
        }
        if (next % 10 === 0) {
          persistProgress(
            answers,
            currentIndex,
            next,
            violationCount,
            violationLogs
          );
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [
    bootStatus,
    totalSeconds,
    handleFinalSubmit,
    persistProgress,
    answers,
    currentIndex,
    violationCount,
    violationLogs,
  ]);

  const handleSelectOption = (optionId: string) => {
    if (!currentQuestion) return;
    const prev = answers[currentQuestion.id];
    const nextAnswers: Record<string, StudentAnswer> = {
      ...answers,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        selectedOptionId: optionId,
        isDoubt: prev?.isDoubt ?? false,
        answeredAt: new Date().toISOString(),
      },
    };
    setAnswers(nextAnswers);
    persistProgress(
      nextAnswers,
      currentIndex,
      elapsedSeconds,
      violationCount,
      violationLogs
    );
    setSavePulse(true);
    setTimeout(() => setSavePulse(false), 700);
  };

  const handleToggleDoubt = () => {
    if (!currentQuestion) return;
    const prev = answers[currentQuestion.id];
    const nextAnswers: Record<string, StudentAnswer> = {
      ...answers,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        selectedOptionId: prev?.selectedOptionId ?? null,
        isDoubt: !prev?.isDoubt,
        answeredAt: prev?.answeredAt ?? new Date().toISOString(),
      },
    };
    setAnswers(nextAnswers);
    persistProgress(
      nextAnswers,
      currentIndex,
      elapsedSeconds,
      violationCount,
      violationLogs
    );
  };

  const handleSelectQuestionIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(shuffledQuestions.length - 1, idx));
    setCurrentIndex(clamped);
    persistProgress(
      answers,
      clamped,
      elapsedSeconds,
      violationCount,
      violationLogs
    );
  };

  const handleViolation = useCallback(
    (log: ViolationLog) => {
      setViolationCount((prevCount) => {
        const nextCount = prevCount + 1;
        setViolationLogs((prevLogs) => {
          const nextLogs = [...prevLogs, log];
          persistProgress(
            answers,
            currentIndex,
            elapsedRef.current,
            nextCount,
            nextLogs
          );
          return nextLogs;
        });
        return nextCount;
      });
    },
    [answers, currentIndex, persistProgress]
  );

  // Keyboard navigation accessibility (ArrowLeft / ArrowRight)
  useEffect(() => {
    if (bootStatus !== 'ready') return;
    const onKey = (e: KeyboardEvent) => {
      if (submitModalOpen || mobilePaletteOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        handleSelectQuestionIndex(currentIndex - 1);
      } else if (
        e.key === 'ArrowRight' &&
        currentIndex < shuffledQuestions.length - 1
      ) {
        handleSelectQuestionIndex(currentIndex + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (bootStatus === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-xs font-bold text-slate-600 shadow-sm">
          Menyiapkan Ruang Ujian &amp; Memverifikasi Paket Soal...
        </div>
      </div>
    );
  }

  if (bootStatus === 'blocked') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <main
          role="alert"
          className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-black text-slate-950">
            Ujian Tidak Dapat Dimulai
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {blockError}
          </p>
          <div className="mt-6">
            <Link
              href="/student"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali ke Portal Siswa</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (bootStatus === 'submitted_pending_sync') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <main className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusBadge status="pending_sync" dot />
            <span className="font-mono text-xs font-bold text-slate-500">
              {examHeader.packageCode}
            </span>
          </div>
          <h1 className="mt-2 text-xl font-black text-slate-950 sm:text-2xl">
            Lembar Jawaban Tersimpan Lokal!
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
            Ujian Anda telah selesai dikumpulkan secara lokal di perangkat ini tanpa memerlukan
            koneksi internet. Jangan khawatir—seluruh jawaban tersimpan aman di IndexedDB dan akan
            otomatis dikirim serta dinilai di server segera saat jaringan internet aktif kembali.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={!isOnline}
              onClick={async () => {
                const res = await synchronizePendingOfflineQueue({
                  studentId: student?.studentId,
                });
                if (res.submissions[0]) {
                  router.push(`/report/${res.submissions[0].id}`);
                }
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RefreshCw className="h-4 w-4" />
              <span>
                {isOnline
                  ? 'Sinkronkan & Lihat Nilai Sekarang'
                  : 'Menunggu Sinyal Internet...'}
              </span>
            </button>
            <Link
              href="/student"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Ke Portal Siswa
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const answeredCount = shuffledQuestions.filter(
    (q) => answers[q.id]?.selectedOptionId && !answers[q.id]?.isDoubt
  ).length;
  const doubtCount = shuffledQuestions.filter((q) =>
    Boolean(answers[q.id]?.isDoubt)
  ).length;
  const unansweredCount = Math.max(
    0,
    shuffledQuestions.length - answeredCount - doubtCount
  );

  return (
    <div className="exam-lockdown-surface flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <SecurityLockdown
        enabled={examHeader.strictLockdown}
        maxViolations={examHeader.maxViolationCount}
        onViolation={handleViolation}
        onAutoSubmit={handleFinalSubmit}
        violationCount={violationCount}
      />

      {/* Sticky Non-Overlapping Exam Topbar (Responsive 320px -> 1440px+) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[60px] max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-xs font-black text-white">
              RA
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-slate-950 sm:text-sm">
                {examHeader.title}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {student?.studentName} · {examHeader.packageCode}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Network + Local Save Pill */}
            <span
              data-testid="exam-network-badge"
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold sm:inline-flex ${
                isOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3 w-3 text-emerald-600" />
              ) : (
                <CloudOff className="h-3 w-3 text-amber-700" />
              )}
              <span>
                {savePulse
                  ? 'Tersimpan Lokal'
                  : isOnline
                    ? 'Online · Auto-Save'
                    : 'Mode Offline · Lokal'}
              </span>
            </span>

            {/* Countdown Timer */}
            <div
              role="timer"
              aria-label="Sisa waktu pengerjaan"
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-xs font-black sm:px-3.5 sm:text-sm ${
                secondsRemaining < 300
                  ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-slate-900 bg-slate-950 text-white'
              }`}
            >
              <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{formatTimer(secondsRemaining)}</span>
            </div>

            {/* Mobile Question Palette Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobilePaletteOpen(true)}
              aria-label="Buka daftar nomor soal"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-sm lg:hidden"
            >
              <LayoutGrid className="h-4 w-4 text-sky-600" />
              <span>
                {currentIndex + 1}/{shuffledQuestions.length}
              </span>
            </button>
          </div>
        </div>

        {!isOnline && (
          <div className="border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-center text-[11px] font-semibold text-amber-900">
            Koneksi internet terputus — Anda sedang mengerjakan dalam Mode Offline. Seluruh jawaban
            tersimpan aman di perangkat.
          </div>
        )}
      </header>

      {/* Main Examination Canvas (padded bottom so sticky mobile action bar never overlaps content) */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-start gap-6 px-3 pb-28 pt-4 sm:px-6 sm:pt-6 lg:grid-cols-12 lg:pb-12">
        {/* Question Card */}
        <section className="space-y-4 lg:col-span-8">
          {currentQuestion ? (
            <article className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-slate-950 px-3 py-1 text-xs font-black text-white sm:text-sm">
                    Soal No. {currentIndex + 1}
                  </span>
                  <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800">
                    {currentQuestion.topic}
                  </span>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  Bobot {currentQuestion.weight} Poin
                </span>
              </div>

              {/* Above-Prompt Images */}
              <QuestionAssetRenderer
                assets={currentQuestion.assets}
                placementFilter="above_prompt"
                offlineBlobUrls={offlineBlobUrls}
              />

              {/* Prompt Text & KaTeX */}
              <div className="text-sm font-medium leading-relaxed text-slate-900 sm:text-base">
                <KaTeXRenderer content={currentQuestion.prompt} />
              </div>

              {/* Inline / Below-Prompt Images (plus legacy imageUrl fallback) */}
              <QuestionAssetRenderer
                assets={currentQuestion.assets}
                legacyImageUrl={currentQuestion.imageUrl}
                placementFilter={['inline_prompt', 'below_prompt']}
                offlineBlobUrls={offlineBlobUrls}
              />

              {/* Touch-Friendly Answer Buttons (>= 52px height) */}
              <div
                role="radiogroup"
                aria-label={`Pilihan jawaban soal nomor ${currentIndex + 1}`}
                className="space-y-2.5 pt-1"
              >
                {currentQuestion.options.map((opt) => {
                  const isSelected =
                    answers[currentQuestion.id]?.selectedOptionId === opt.id;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectOption(opt.id)}
                      className={`flex min-h-[52px] w-full flex-col gap-2.5 rounded-2xl border-2 p-3.5 text-left transition sm:p-4 ${
                        isSelected
                          ? 'border-slate-950 bg-sky-50/70 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex w-full items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black transition sm:text-sm ${
                            isSelected
                              ? 'bg-slate-950 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {opt.id}
                        </span>
                        <div className="min-w-0 flex-1 text-xs font-medium text-slate-900 sm:text-sm">
                          <KaTeXRenderer content={opt.text} />
                        </div>
                      </div>

                      <QuestionAssetRenderer
                        assets={currentQuestion.assets}
                        optionId={opt.id}
                        offlineBlobUrls={offlineBlobUrls}
                      />
                    </button>
                  );
                })}
              </div>
            </article>
          ) : null}
        </section>

        {/* Desktop Persistent Question Palette Sidebar */}
        <aside className="hidden space-y-4 lg:col-span-4 lg:block">
          <QuestionPalette
            questions={shuffledQuestions}
            currentIndex={currentIndex}
            answers={answers}
            onSelectIndex={handleSelectQuestionIndex}
            isOpen
          />
          <button
            type="button"
            onClick={() => setSubmitModalOpen(true)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Send className="h-4 w-4" />
            <span>Selesai &amp; Kumpulkan Ujian</span>
          </button>
        </aside>
      </main>

      {/* Sticky Bottom Navigation Bar (Mobile & Tablet + Desktop convenience) */}
      <nav
        aria-label="Navigasi pengerjaan soal"
        className="safe-area-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pt-2.5 backdrop-blur"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <button
            type="button"
            onClick={() => handleSelectQuestionIndex(currentIndex - 1)}
            disabled={currentIndex === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 sm:px-4"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden xs:inline sm:inline">Sebelumnya</span>
          </button>

          <button
            type="button"
            onClick={handleToggleDoubt}
            aria-pressed={Boolean(
              currentQuestion && answers[currentQuestion.id]?.isDoubt
            )}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition sm:px-4 ${
              currentQuestion && answers[currentQuestion.id]?.isDoubt
                ? 'border-amber-500 bg-amber-400 text-amber-950'
                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>Ragu-ragu</span>
          </button>

          {currentIndex < shuffledQuestions.length - 1 ? (
            <button
              type="button"
              onClick={() => handleSelectQuestionIndex(currentIndex + 1)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 sm:px-5"
            >
              <span>Selanjutnya</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700 sm:px-5"
            >
              <Send className="h-4 w-4" />
              <span>Kumpulkan</span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Question Palette Modal Drawer */}
      <Modal
        open={mobilePaletteOpen}
        onClose={() => setMobilePaletteOpen(false)}
        title="Daftar Nomor Soal"
        description={`Terjawab ${answeredCount} dari ${shuffledQuestions.length} butir soal`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <QuestionPalette
            questions={shuffledQuestions}
            currentIndex={currentIndex}
            answers={answers}
            onSelectIndex={handleSelectQuestionIndex}
            onClose={() => setMobilePaletteOpen(false)}
            isOpen
            compact
          />
          <button
            type="button"
            onClick={() => {
              setMobilePaletteOpen(false);
              setSubmitModalOpen(true);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white"
          >
            <Send className="h-4 w-4" />
            <span>Selesai &amp; Kumpulkan Jawaban</span>
          </button>
        </div>
      </Modal>

      {/* Submit Confirmation Modal */}
      <Modal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        title="Kumpulkan Lembar Jawaban?"
        description={
          isOnline
            ? 'Jawaban akan dikirim dan dinilai langsung oleh server.'
            : 'Perangkat sedang offline: jawaban akan disimpan di antrean sinkronisasi lokal.'
        }
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-center font-bold">
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-800">
              <div className="text-base font-black">{answeredCount}</div>
              <div>Dijawab</div>
            </div>
            <div className="rounded-xl bg-amber-50 p-2 text-amber-900">
              <div className="text-base font-black">{doubtCount}</div>
              <div>Ragu</div>
            </div>
            <div className="rounded-xl bg-slate-200/70 p-2 text-slate-700">
              <div className="text-base font-black">{unansweredCount}</div>
              <div>Kosong</div>
            </div>
          </div>

          {unansweredCount > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Masih terdapat <strong>{unansweredCount} soal</strong> yang belum dijawab.
              </span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={() => setSubmitModalOpen(false)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700"
            >
              Periksa Kembali
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitModalOpen(false);
                handleFinalSubmit();
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>
                {isSubmitting
                  ? 'Memproses...'
                  : isOnline
                    ? 'Ya, Kumpulkan'
                    : 'Simpan & Selesai Offline'}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function ExamRoomPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ExamRoomInner />
    </Suspense>
  );
}
