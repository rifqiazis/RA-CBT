'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CloudOff,
  RefreshCw,
} from 'lucide-react';
import {
  listOfflinePackagesForStudent,
  listOfflineSyncQueueItems,
  type StoredOfflinePackageRecord,
  type StoredOfflineSyncQueueItem,
} from '@/lib/offline/indexedDb';
import { synchronizePendingOfflineQueue } from '@/lib/offline/syncEngine';
import {
  EmptyState,
  OfflineStatusIndicator,
  StatusBadge,
  ToastNotification,
} from '@/components/ui';

export default function OfflineRecoveryShellPage() {
  const [packages, setPackages] = useState<StoredOfflinePackageRecord[]>([]);
  const [queue, setQueue] = useState<StoredOfflineSyncQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadLocalRecords = useCallback(async () => {
    try {
      const [pkgs, q] = await Promise.all([
        listOfflinePackagesForStudent(),
        listOfflineSyncQueueItems(),
      ]);
      setPackages(pkgs);
      setQueue(q);
    } catch {}
  }, []);

  useEffect(() => {
    loadLocalRecords();
  }, [loadLocalRecords]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await synchronizePendingOfflineQueue();
      await loadLocalRecords();
      if (res.syncedCount > 0) {
        setToast(`${res.syncedCount} lembar jawaban berhasil disinkronkan ke server!`);
      } else if (res.failedCount > 0) {
        setToast('Koneksi belum tersedia. Jawaban tetap aman tersimpan di perangkat ini.');
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-xs font-black text-white">
              RA
            </div>
            <div>
              <p className="text-sm font-black text-slate-950">
                RA-CBT Offline Recovery Shell
              </p>
              <p className="text-xs text-slate-500">
                Lanjutkan ujian yang telah diunduh atau kelola antrean sinkronisasi jawaban
              </p>
            </div>
          </div>
          <OfflineStatusIndicator
            pendingSyncCount={
              queue.filter((q) => q.status === 'pending_sync' || q.status === 'failed')
                .length
            }
            isSyncing={syncing}
            onTriggerSync={handleManualSync}
          />
        </header>

        <ToastNotification message={toast} onDismiss={() => setToast(null)} />

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-black text-slate-950">
                Paket Ujian Tersimpan di Perangkat Ini ({packages.length})
              </h1>
              <p className="text-xs text-slate-500">
                Data dimuat langsung dari IndexedDB tanpa memerlukan akses jaringan.
              </p>
            </div>
            <Link
              href="/student"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Portal Siswa</span>
            </Link>
          </div>

          {packages.length === 0 ? (
            <EmptyState
              icon={CloudOff}
              title="Belum ada paket ujian yang diunduh"
              description="Hubungkan perangkat ke internet, masuk ke Portal Siswa (/student), lalu tekan tombol 'Unduh Paket Offline' sebelum memulai ujian tanpa internet."
            />
          ) : (
            <div className="space-y-3">
              {packages.map((rec) => (
                <div
                  key={rec.cacheKey}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        {rec.pkg.packageCode}
                      </span>
                      <StatusBadge status={rec.status} dot />
                    </div>
                    <h2 className="mt-1.5 text-sm font-extrabold text-slate-900">
                      {rec.pkg.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Peserta: {rec.pkg.lease.studentName} ({rec.pkg.lease.studentId}) ·{' '}
                      {rec.pkg.questions.length} soal · {rec.pkg.durationMinutes} menit
                    </p>
                  </div>

                  {rec.status === 'ready' || rec.status === 'in_progress' ? (
                    <Link
                      href={`/exam/${rec.examId}?offline=1`}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
                    >
                      <span>
                        {rec.status === 'in_progress'
                          ? 'Lanjutkan Ujian'
                          : 'Mulai Ujian Offline'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-950">
                Antrean &amp; Riwayat Sinkronisasi Jawaban ({queue.length})
              </h2>
              <p className="text-xs text-slate-500">
                Jawaban lokal tidak pernah dihapus sebelum menerima konfirmasi penilaian server.
              </p>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={handleManualSync}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sinkronkan Sekarang</span>
            </button>
          </div>

          {queue.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              Belum ada pengumpulan jawaban offline pada perangkat ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {queue.map((item) => (
                <div
                  key={item.idempotencyKey}
                  className="rounded-2xl border border-slate-200 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900">
                      [{item.packageCode}] {item.examTitle}
                    </span>
                    <StatusBadge
                      status={item.status === 'failed' ? 'sync_error' : item.status}
                      dot
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Dikumpulkan lokal:{' '}
                    {new Date(item.submittedAt).toLocaleString('id-ID')} · Percobaan sync:{' '}
                    {item.retryCount}
                  </p>
                  {item.lastError && item.status !== 'synced' && (
                    <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      {item.lastError}
                    </p>
                  )}
                  {item.status === 'synced' && item.serverSubmissionId && (
                    <div className="mt-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Terkonfirmasi server ({item.serverSubmissionId})
                      </span>
                      <Link
                        href={`/report/${item.serverSubmissionId}`}
                        className="font-bold text-sky-700 hover:underline"
                      >
                        Lihat Hasil →
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
