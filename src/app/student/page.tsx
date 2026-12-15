'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  CloudDownload,
  CloudOff,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  Exam,
  OfflineExamLifecycleState,
  StudentSubmission,
  StudentUser,
} from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_SUBMISSIONS } from '@/lib/store';
import { getAuthSession, logout } from '@/lib/auth';
import { fetchFromCloudDatabase } from '@/lib/cloudDb';
import {
  listOfflinePackagesForStudent,
  listOfflineSyncQueueItems,
  type StoredOfflinePackageRecord,
  type StoredOfflineSyncQueueItem,
} from '@/lib/offline/indexedDb';
import {
  prepareExamPackageForOffline,
  type OfflinePreparationProgress,
} from '@/lib/offline/packageManager';
import { synchronizePendingOfflineQueue } from '@/lib/offline/syncEngine';
import {
  DashboardLayout,
  EmptyState,
  PageHeader,
  StatusBadge,
  ToastNotification,
  type WorkspaceNavItem,
} from '@/components/ui';

const STUDENT_NAV: WorkspaceNavItem[] = [
  { href: '/student', label: 'Ujian & Persiapan Offline', icon: LayoutDashboard, exact: true },
  { href: '/offline', label: 'Pemulihan & Antrean Sync', icon: CloudOff },
];

export default function StudentDashboardPage() {
  const router = useRouter();

  const [student, setStudent] = useState<StudentUser | null>(null);
  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [submissions, setSubmissions] =
    useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);
  const [selectedExamId, setSelectedExamId] = useState<string>(INITIAL_EXAMS[0].id);
  const [enteredToken, setEnteredToken] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error' | 'info'>('success');

  // Offline PWA State
  const [isOnline, setIsOnline] = useState(true);
  const [offlinePackages, setOfflinePackages] = useState<
    Record<string, StoredOfflinePackageRecord>
  >({});
  const [syncQueue, setSyncQueue] = useState<StoredOfflineSyncQueueItem[]>([]);
  const [downloadingExamId, setDownloadingExamId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] =
    useState<OfflinePreparationProgress | null>(null);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const notify = (msg: string, tone: 'success' | 'error' | 'info' = 'success') => {
    setToastTone(tone);
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4500);
  };

  const refreshIndexedDbState = useCallback(async (studentNisn: string) => {
    try {
      const [pkgs, queue] = await Promise.all([
        listOfflinePackagesForStudent(studentNisn),
        listOfflineSyncQueueItems(studentNisn),
      ]);
      const map: Record<string, StoredOfflinePackageRecord> = {};
      for (const rec of pkgs) {
        map[rec.examId] = rec;
      }
      setOfflinePackages(map);
      setSyncQueue(queue);
    } catch {
      // IndexedDB unavailable in restricted frame
    }
  }, []);

  const loadExamsAndSubmissions = useCallback(
    async (currentStudent: StudentUser) => {
      // Load cached exams first so page works even when opened offline
      const savedExams = localStorage.getItem('cbt_all_exam_packages');
      if (savedExams) {
        try {
          const parsed: Exam[] = JSON.parse(savedExams);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setExams(parsed);
            setSelectedExamId((prev) =>
              parsed.some((p) => p.id === prev) ? prev : parsed[0].id
            );
          }
        } catch {}
      }

      const savedSubs = localStorage.getItem('cbt_all_submissions');
      if (savedSubs) {
        try {
          const parsedSubs: StudentSubmission[] = JSON.parse(savedSubs);
          if (Array.isArray(parsedSubs)) {
            setSubmissions(parsedSubs);
          }
        } catch {}
      }

      await refreshIndexedDbState(currentStudent.nisn);

      // If online, pull latest exam catalog from server & cloud
      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const cloudData = await fetchFromCloudDatabase();
          if (cloudData?.exams && cloudData.exams.length > 0) {
            setExams(cloudData.exams);
            if (cloudData.submissions) {
              setSubmissions(cloudData.submissions);
            }
          }
        } catch {}
      }
    },
    [refreshIndexedDbState]
  );

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const session = getAuthSession();
    if (!session || session.user.role !== 'murid') {
      router.push('/login?role=student');
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }

    const currentStudent = session.user as StudentUser;
    setStudent(currentStudent);
    loadExamsAndSubmissions(currentStudent);

    const onQueueEvent = () => {
      refreshIndexedDbState(currentStudent.nisn);
      const savedSubs = localStorage.getItem('cbt_all_submissions');
      if (savedSubs) {
        try {
          setSubmissions(JSON.parse(savedSubs));
        } catch {}
      }
    };
    window.addEventListener('racbt:offline-queue-updated', onQueueEvent);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('racbt:offline-queue-updated', onQueueEvent);
    };
  }, [router, loadExamsAndSubmissions, refreshIndexedDbState]);

  const handleDownloadOfflinePackage = async (examId: string) => {
    if (!student) return;
    setDownloadingExamId(examId);
    setDownloadProgress(null);

    const result = await prepareExamPackageForOffline({
      examId,
      student,
      onProgress: (prog) => setDownloadProgress(prog),
    });

    setDownloadingExamId(null);
    await refreshIndexedDbState(student.nisn);

    if (result.ok) {
      notify(
        `Paket "${result.pkg.title}" siap offline (${result.pkg.questions.length} soal, ${result.downloadedAssetsCount} gambar terverifikasi SHA-256).`,
        'success'
      );
    } else {
      setDownloadProgress(null);
      notify(result.error, 'error');
    }
  };

  const handleManualSync = async () => {
    if (!student) return;
    setIsSyncingQueue(true);
    try {
      const res = await synchronizePendingOfflineQueue({
        studentId: student.nisn,
      });
      await loadExamsAndSubmissions(student);
      if (res.syncedCount > 0) {
        notify(
          `${res.syncedCount} lembar jawaban offline berhasil dinilai dan dikonfirmasi server!`,
          'success'
        );
      } else if (res.failedCount > 0) {
        notify(
          'Sebagian antrean belum dapat disinkronkan. Periksa koneksi internet atau status masa berlaku paket.',
          'info'
        );
      }
    } finally {
      setIsSyncingQueue(false);
    }
  };

  if (!student) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-xs font-bold text-slate-600 shadow-sm">
          Memuat Portal Siswa...
        </div>
      </div>
    );
  }

  const activeExam = exams.find((e) => e.id === selectedExamId) || exams[0];

  const getExamAttempts = (examId: string) =>
    submissions.filter(
      (s) =>
        (s.studentId.trim().toLowerCase() === student.nisn.trim().toLowerCase() ||
          s.studentName.trim().toLowerCase() === student.name.trim().toLowerCase()) &&
        s.examId === examId
    );

  const getOfflineStateForExam = (examId: string): OfflineExamLifecycleState => {
    if (downloadingExamId === examId) return 'downloading';
    const queueMatch = syncQueue.find((q) => q.examId === examId);
    if (queueMatch) {
      if (queueMatch.status === 'pending_sync' || queueMatch.status === 'syncing') {
        return 'pending_sync';
      }
      if (queueMatch.status === 'failed') {
        return 'sync_error';
      }
    }
    const pkgRec = offlinePackages[examId];
    return pkgRec?.status ?? 'not_downloaded';
  };

  const activeAttempts = getExamAttempts(activeExam.id);
  const maxAttempts = activeExam.settings?.maxAttempts || 2;
  const activeOfflineState = getOfflineStateForExam(activeExam.id);
  const isLimitReached = activeAttempts.length >= maxAttempts;
  const hasPreparedOfflinePkg = Boolean(offlinePackages[activeExam.id]);
  const isBlockedBecauseOfflineUnprepared = !isOnline && !hasPreparedOfflinePkg;

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    setTokenError(null);

    if (isLimitReached) {
      setTokenError(
        `Batas pengerjaan tercapai (${activeAttempts.length}/${maxAttempts} kesempatan telah digunakan).`
      );
      return;
    }

    if (isBlockedBecauseOfflineUnprepared) {
      setTokenError(
        'Perangkat sedang offline dan paket soal ini belum diunduh sebelumnya. Hubungkan ke internet untuk mengunduh paket terlebih dahulu.'
      );
      return;
    }

    // Require token unless resuming an already in-progress offline attempt
    if (
      activeOfflineState !== 'in_progress' &&
      activeExam.token &&
      enteredToken.trim().toUpperCase() !== activeExam.token.toUpperCase()
    ) {
      setTokenError('Token ruang ujian tidak sesuai. Periksa token dari Pengawas Ujian.');
      return;
    }

    localStorage.setItem(
      'cbt_student_session',
      JSON.stringify({
        studentName: student.name,
        studentId: student.nisn,
        studentClass: student.className,
        schoolId: student.schoolId,
        examId: activeExam.id,
      })
    );
    localStorage.setItem('cbt_active_exam', JSON.stringify(activeExam));

    const targetUrl = `/exam/${activeExam.id}${hasPreparedOfflinePkg ? '?offline=1' : ''}`;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      window.location.assign(targetUrl);
    } else {
      router.push(targetUrl);
    }
  };

  const myAllSubmissions = submissions.filter(
    (s) =>
      s.studentId.trim().toLowerCase() === student.nisn.trim().toLowerCase() ||
      s.studentName.trim().toLowerCase() === student.name.trim().toLowerCase()
  );

  const pendingQueueItems = syncQueue.filter(
    (q) => q.status === 'pending_sync' || q.status === 'failed'
  );

  return (
    <DashboardLayout
      workspaceLabel="Student Portal"
      workspaceTitle="Ruang Peserta & Persiapan Offline"
      schoolOrOrgName={student.schoolName || 'SMP Negeri 1 Nusantara'}
      activePath="/student"
      navItems={STUDENT_NAV}
      breadcrumbs={[{ label: 'Student' }, { label: 'Daftar Ujian' }]}
      userDisplayName={student.name}
      userSubtext={`NISN ${student.nisn} · Kelas ${student.className}`}
      onLogout={() => {
        logout();
        router.push('/');
      }}
      footerTitle="Mode Ujian Offline-First"
      footerDescription="Unduh paket soal saat online, kerjakan tanpa sinyal internet, dan biarkan sistem menyinkronkan jawaban otomatis saat jaringan pulih."
    >
      <PageHeader
        eyebrow={`Peserta Aktif · Kelas ${student.className}`}
        title={`Halo, ${student.name}`}
        description="Siapkan paket ujian untuk mode offline atau masukkan token ruang dari pengawas untuk memulai asesmen."
        actions={
          <button
            type="button"
            disabled={isRefreshing}
            onClick={async () => {
              setIsRefreshing(true);
              await loadExamsAndSubmissions(student);
              setIsRefreshing(false);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Segarkan Paket</span>
          </button>
        }
      />

      {toastMsg && (
        <div className="mb-5">
          <ToastNotification
            message={toastMsg}
            tone={toastTone}
            onDismiss={() => setToastMsg(null)}
          />
        </div>
      )}

      {/* Pending Sync Banner when Offline Submissions Exist */}
      {pendingQueueItems.length > 0 && (
        <section
          aria-label="Status sinkronisasi jawaban tertunda"
          className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="text-xs text-amber-950">
              <p className="font-extrabold">
                {pendingQueueItems.length} Lembar Jawaban Tersimpan Lokal &amp; Menunggu
                Sinkronisasi
              </p>
              <p className="mt-0.5 text-amber-800">
                Jawaban Anda aman di IndexedDB perangkat ini. Sistem akan mengirim dan menilai di
                server segera saat internet aktif.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!isOnline || isSyncingQueue}
            onClick={handleManualSync}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingQueue ? 'animate-spin' : ''}`} />
            <span>{isSyncingQueue ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
          </button>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Available Examinations & Offline Download */}
        <section className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7 lg:col-span-7">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-black text-slate-950">
              Paket Ujian Tersedia ({exams.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Unduh paket soal terlebih dahulu saat online agar ujian tetap berjalan lancar meski
              koneksi terputus.
            </p>
          </div>

          {downloadProgress && downloadingExamId && (
            <div
              role="status"
              className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950"
            >
              <div className="flex items-center justify-between font-bold">
                <span>{downloadProgress.message}</span>
                <span>
                  {Math.round(
                    (downloadProgress.completedSteps /
                      Math.max(1, downloadProgress.totalSteps)) *
                      100
                  )}
                  %
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sky-200">
                <div
                  className="h-full rounded-full bg-sky-600 transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (downloadProgress.completedSteps /
                          Math.max(1, downloadProgress.totalSteps)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          <form onSubmit={handleStartExam} className="space-y-4">
            <div className="space-y-3">
              {exams.map((pkg) => {
                const isSelected = pkg.id === selectedExamId;
                const pkgAttempts = getExamAttempts(pkg.id);
                const limit = pkg.settings?.maxAttempts || 2;
                const isLocked = pkgAttempts.length >= limit;
                const offlineState = getOfflineStateForExam(pkg.id);
                const preparedRec = offlinePackages[pkg.id];

                return (
                  <div
                    key={pkg.id}
                    onClick={() => {
                      setSelectedExamId(pkg.id);
                      setTokenError(null);
                    }}
                    className={`cursor-pointer rounded-2xl border-2 p-4 transition ${
                      isLocked
                        ? 'border-rose-200 bg-rose-50/40'
                        : isSelected
                          ? 'border-slate-950 bg-slate-50/90 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          {pkg.packageCode}
                        </span>
                        <span className="text-xs font-bold text-slate-600">
                          {pkg.subject}
                        </span>
                        {isLocked ? (
                          <StatusBadge
                            label={`Terkunci (${pkgAttempts.length}/${limit})`}
                            tone="danger"
                          />
                        ) : (
                          <StatusBadge
                            label={`${pkgAttempts.length}/${limit} Kesempatan`}
                            tone={pkgAttempts.length === 0 ? 'success' : 'warning'}
                          />
                        )}

                        {offlineState === 'ready' && (
                          <StatusBadge status="ready" dot />
                        )}
                        {offlineState === 'in_progress' && (
                          <StatusBadge label="Draft Lokal Tersimpan" tone="primary" dot />
                        )}
                        {offlineState === 'pending_sync' && (
                          <StatusBadge status="pending_sync" dot />
                        )}
                        {offlineState === 'synced' && (
                          <StatusBadge status="synced" dot />
                        )}
                        {offlineState === 'sync_error' && (
                          <StatusBadge status="sync_error" dot />
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {pkg.durationMinutes} Menit
                      </span>
                    </div>

                    <h3 className="mt-2 text-sm font-extrabold text-slate-900">
                      {pkg.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {pkg.grade} · {pkg.questions.length} Butir Soal · KKM {pkg.passingScore}
                    </p>

                    {!isLocked && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                        <span className="text-[11px] text-slate-500">
                          {preparedRec
                            ? `Siap offline s.d. ${new Date(
                                preparedRec.pkg.lease.expiresAt
                              ).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : 'Belum disiapkan untuk mode offline'}
                        </span>

                        <button
                          type="button"
                          disabled={!isOnline || downloadingExamId === pkg.id}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleDownloadOfflinePackage(pkg.id);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <CloudDownload className="h-3.5 w-3.5 text-sky-600" />
                          <span>
                            {downloadingExamId === pkg.id
                              ? 'Mengunduh...'
                              : preparedRec
                                ? 'Perbarui Paket Offline'
                                : 'Unduh Paket Offline'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Launch Controls */}
            {isLimitReached ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                <div className="flex items-center gap-2 font-extrabold">
                  <Lock className="h-4 w-4 text-rose-600" />
                  <span>Kuota Percobaan Habis ({maxAttempts}/{maxAttempts})</span>
                </div>
                <p className="mt-1 leading-relaxed text-rose-800">
                  Akun Anda telah menyelesaikan paket <strong>{activeExam.packageCode}</strong>{' '}
                  sebanyak {maxAttempts} kali. Skor tertinggi Anda:{' '}
                  <strong>
                    {Math.max(...activeAttempts.map((s) => s.scorePercentage))}/100
                  </strong>
                  .
                </p>
              </div>
            ) : (
              <>
                {!isOnline && hasPreparedOfflinePkg && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                    <strong>Mode Offline Aktif:</strong> Anda dapat memulai paket yang telah
                    berstatus <em>Offline Ready</em> ini tanpa internet. Jawaban akan disinkronkan
                    setelah jaringan tersedia kembali.
                  </div>
                )}

                {activeOfflineState !== 'in_progress' && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="exam-room-token"
                        className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-sky-600" />
                        <span>Token Ruang Ujian</span>
                      </label>
                      {activeExam.token && (
                        <span className="text-[11px] text-slate-500">
                          Token sesi:{' '}
                          <code className="font-mono font-bold text-slate-900">
                            {activeExam.token}
                          </code>
                        </span>
                      )}
                    </div>
                    <input
                      id="exam-room-token"
                      type="text"
                      required
                      value={enteredToken}
                      onChange={(e) => setEnteredToken(e.target.value.toUpperCase())}
                      placeholder="Masukkan token ruang dari pengawas"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-bold uppercase tracking-widest text-slate-900 outline-none focus:border-slate-950"
                    />
                  </div>
                )}
              </>
            )}

            {tokenError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{tokenError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLimitReached || isBlockedBecauseOfflineUnprepared}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 sm:text-sm"
            >
              {isLimitReached ? (
                <>
                  <Lock className="h-4 w-4" />
                  <span>Paket Soal Terkunci (Limit 2x Tercapai)</span>
                </>
              ) : activeOfflineState === 'in_progress' ? (
                <>
                  <span>Lanjutkan Pengerjaan yang Tersimpan Lokal</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <span>
                    Mulai Mengerjakan (Kesempatan ke-{activeAttempts.length + 1})
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right 5 Cols: Instructions, Offline Honesty & Examination History / Rapor Pintar */}
        <div className="space-y-5 lg:col-span-5">
          {/* Instructions */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <BookOpen className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Tata Tertib &amp; Alur Offline
                </h2>
                <p className="text-[11px] text-slate-500">
                  Baca petunjuk sebelum memulai sesi ujian
                </p>
              </div>
            </div>

            <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600">
              <li className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <strong>1. Persiapan Online:</strong> Klik <em>Unduh Paket Offline</em> saat sinyal
                stabil untuk menyimpan soal &amp; gambar secara utuh ke perangkat.
              </li>
              <li className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <strong>2. Pengerjaan Aman:</strong> Setiap klik jawaban langsung tersimpan ke
                IndexedDB. Jika browser tertutup atau perangkat restart, buka kembali ujian untuk
                melanjutkan dari nomor terakhir.
              </li>
              <li className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <strong>3. Sinkronisasi &amp; Penilaian Server:</strong> Kunci jawaban tidak pernah
                diunduh ke perangkat. Nilai akhir dihitung oleh server setelah jawaban berhasil
                disinkronkan.
              </li>
            </ol>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p className="leading-relaxed">
                <strong>Catatan Kejujuran &amp; Teknis:</strong> Selama mode offline, sistem tetap
                mencatat perpindahan tab dan anomali jam perangkat untuk diaudit Pengawas saat
                sinkronisasi berlangsung.
              </p>
            </div>
          </section>

          {/* Examination History & Rapor Pintar */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Riwayat Ujian &amp; Rapor Pintar
                </h2>
              </div>
              <span className="text-[11px] font-bold text-slate-400">
                {myAllSubmissions.length} Selesai
              </span>
            </div>

            {myAllSubmissions.length === 0 ? (
              <EmptyState
                icon={Award}
                title="Belum ada riwayat ujian"
                description="Hasil penilaian dan Rapor Pintar akan muncul setelah jawaban Anda selesai disinkronkan."
              />
            ) : (
              <div className="space-y-2.5">
                {myAllSubmissions.slice(0, 5).map((sub) => {
                  const pkg = exams.find((e) => e.id === sub.examId);
                  return (
                    <Link
                      key={sub.id}
                      href={`/report/${sub.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs transition hover:border-slate-300 hover:bg-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-slate-900">
                          {pkg?.title || sub.examId}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          <span>
                            {new Date(sub.submittedAt).toLocaleDateString('id-ID')} ·{' '}
                            {sub.submissionSource === 'offline_synced'
                              ? 'Synced Offline'
                              : 'Online'}
                          </span>
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {pkg?.settings.releaseReport === false ? (
                          <StatusBadge label="Menunggu Rilis" tone="warning" />
                        ) : (
                          <span className="rounded-xl bg-slate-950 px-2.5 py-1 font-mono text-xs font-black text-white">
                            {sub.scorePercentage}/100
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
