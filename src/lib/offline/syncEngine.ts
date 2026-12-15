import type {
  StudentAnswer,
  StudentSafeOfflinePackage,
  StudentSubmission,
  ViolationLog,
} from '@/lib/types';
import {
  deleteOfflineActiveAttempt,
  getOfflineActiveAttempt,
  getOfflinePackageRecord,
  listOfflineSyncQueueItems,
  makeStudentExamKey,
  putOfflineActiveAttempt,
  putOfflinePackageRecord,
  putOfflineSyncQueueItem,
  type StoredOfflineActiveAttempt,
  type StoredOfflineSyncQueueItem,
} from './indexedDb';

export function broadcastOfflineQueueState(detail: {
  pendingCount: number;
  syncing: boolean;
  lastError?: string | null;
}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('racbt:offline-queue-updated', { detail })
    );
  }
}

/**
 * Compares wall-clock delta against expected elapsed tick delta to detect
 * abnormal system clock tampering while offline.
 */
export function evaluateClockDeltaAnomaly(params: {
  previousWallClockMs: number;
  currentWallClockMs: number;
  expectedTickDeltaMs: number;
  toleranceMs?: number;
}): { anomalous: boolean; driftSeconds: number } {
  const tolerance = params.toleranceMs ?? 90_000;
  const wallDelta = params.currentWallClockMs - params.previousWallClockMs;
  const diff = wallDelta - params.expectedTickDeltaMs;
  const anomalous = wallDelta < -10_000 || Math.abs(diff) > tolerance;
  return {
    anomalous,
    driftSeconds: Math.round(Math.abs(diff) / 1000),
  };
}

export async function startOrResumeOfflineAttempt(params: {
  pkg: StudentSafeOfflinePackage;
  nowMs?: number;
}): Promise<StoredOfflineActiveAttempt> {
  const { pkg } = params;
  const studentId = pkg.lease.studentId;
  const existing = await getOfflineActiveAttempt(studentId, pkg.examId);
  const now = params.nowMs ?? Date.now();

  if (existing && existing.status === 'in_progress') {
    return existing;
  }

  const created: StoredOfflineActiveAttempt = {
    attemptKey: makeStudentExamKey(studentId, pkg.examId),
    attemptId: `sub_off_${pkg.examId}_${Date.now()}`,
    idempotencyKey: pkg.lease.idempotencyKey,
    studentId,
    examId: pkg.examId,
    lease: pkg.lease,
    startedAt: new Date(now).toISOString(),
    lastSavedWallClockMs: now,
    accumulatedElapsedSeconds: 0,
    clockDriftSeconds: 0,
    suspiciousFlags: [],
    currentIndex: 0,
    answers: {},
    violationCount: 0,
    violationLogs: [],
    status: 'in_progress',
  };

  await putOfflineActiveAttempt(created);

  const pkgRecord = await getOfflinePackageRecord(studentId, pkg.examId);
  if (pkgRecord) {
    await putOfflinePackageRecord({
      ...pkgRecord,
      status: 'in_progress',
    });
  }

  return created;
}

export async function persistOfflineAttemptProgress(params: {
  studentId: string;
  examId: string;
  answers: Record<string, StudentAnswer>;
  currentIndex: number;
  accumulatedElapsedSeconds: number;
  violationCount: number;
  violationLogs: ViolationLog[];
  nowMs?: number;
}): Promise<StoredOfflineActiveAttempt | null> {
  const existing = await getOfflineActiveAttempt(params.studentId, params.examId);
  if (!existing) return null;

  const now = params.nowMs ?? Date.now();
  const elapsedDiffMs =
    Math.max(0, params.accumulatedElapsedSeconds - existing.accumulatedElapsedSeconds) *
    1000;

  const anomaly = evaluateClockDeltaAnomaly({
    previousWallClockMs: existing.lastSavedWallClockMs,
    currentWallClockMs: now,
    expectedTickDeltaMs: elapsedDiffMs,
  });

  const flags = new Set(existing.suspiciousFlags);
  let maxDrift = existing.clockDriftSeconds;
  if (anomaly.anomalous) {
    flags.add('abnormal_clock_change_detected');
    maxDrift = Math.max(maxDrift, anomaly.driftSeconds);
  }

  const updated: StoredOfflineActiveAttempt = {
    ...existing,
    answers: params.answers,
    currentIndex: params.currentIndex,
    accumulatedElapsedSeconds: params.accumulatedElapsedSeconds,
    lastSavedWallClockMs: now,
    clockDriftSeconds: maxDrift,
    suspiciousFlags: Array.from(flags),
    violationCount: params.violationCount,
    violationLogs: params.violationLogs,
  };

  await putOfflineActiveAttempt(updated);
  return updated;
}

export async function enqueueLocalSubmissionForSync(params: {
  pkg: StudentSafeOfflinePackage;
  attempt: StoredOfflineActiveAttempt;
  answers: Record<string, StudentAnswer>;
  monotonicDurationSeconds: number;
  violationCount: number;
  violationLogs: ViolationLog[];
  submittedAtIso?: string;
}): Promise<StoredOfflineSyncQueueItem> {
  const submittedAt = params.submittedAtIso ?? new Date().toISOString();

  const queueItem: StoredOfflineSyncQueueItem = {
    idempotencyKey: params.pkg.lease.idempotencyKey,
    attemptId: params.attempt.attemptId,
    examId: params.pkg.examId,
    examTitle: params.pkg.title,
    packageCode: params.pkg.packageCode,
    studentId: params.pkg.lease.studentId,
    studentName: params.pkg.lease.studentName,
    studentClass: params.pkg.lease.studentClass,
    lease: params.pkg.lease,
    answers: params.answers,
    startedAt: params.attempt.startedAt,
    submittedAt,
    monotonicDurationSeconds: Math.max(1, Math.round(params.monotonicDurationSeconds)),
    clockDriftSeconds: params.attempt.clockDriftSeconds,
    suspiciousFlags: params.attempt.suspiciousFlags,
    violationCount: params.violationCount,
    violationLogs: params.violationLogs,
    status: 'pending_sync',
    retryCount: 0,
    lastAttemptAt: null,
    lastError: null,
    serverSubmissionId: null,
    syncedAt: null,
  };

  await putOfflineSyncQueueItem(queueItem);

  await putOfflineActiveAttempt({
    ...params.attempt,
    answers: params.answers,
    status: 'submitted_local',
  });

  const pkgRecord = await getOfflinePackageRecord(
    params.pkg.lease.studentId,
    params.pkg.examId
  );
  if (pkgRecord) {
    await putOfflinePackageRecord({
      ...pkgRecord,
      status: 'pending_sync',
    });
  }

  const allQueue = await listOfflineSyncQueueItems();
  const pendingCount = allQueue.filter(
    (q) => q.status === 'pending_sync' || q.status === 'failed'
  ).length;
  broadcastOfflineQueueState({ pendingCount, syncing: false });

  return queueItem;
}

let activeSyncPromise: Promise<{
  syncedCount: number;
  failedCount: number;
  submissions: StudentSubmission[];
}> | null = null;

/**
 * Synchronizes all pending offline examination attempts to `/api/offline/sync`.
 * Protected by a single-flight mutex and server-side `idempotencyKey` validation
 * so repeated triggers never produce duplicate submissions.
 */
export async function synchronizePendingOfflineQueue(options?: {
  fetchImpl?: typeof fetch;
  studentId?: string;
}): Promise<{
  syncedCount: number;
  failedCount: number;
  submissions: StudentSubmission[];
}> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const fetcher = options?.fetchImpl ?? globalThis.fetch;
    const allItems = await listOfflineSyncQueueItems(options?.studentId);
    const pendingItems = allItems.filter(
      (i) => i.status === 'pending_sync' || i.status === 'failed'
    );

    if (pendingItems.length === 0) {
      broadcastOfflineQueueState({ pendingCount: 0, syncing: false });
      return { syncedCount: 0, failedCount: 0, submissions: [] };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      broadcastOfflineQueueState({
        pendingCount: pendingItems.length,
        syncing: false,
      });
      return {
        syncedCount: 0,
        failedCount: pendingItems.length,
        submissions: [],
      };
    }

    broadcastOfflineQueueState({
      pendingCount: pendingItems.length,
      syncing: true,
    });

    let syncedCount = 0;
    let failedCount = 0;
    const submissions: StudentSubmission[] = [];

    for (const item of pendingItems) {
      const attemptTime = new Date().toISOString();
      await putOfflineSyncQueueItem({
        ...item,
        status: 'syncing',
        lastAttemptAt: attemptTime,
      });

      try {
        const res = await fetcher('/api/offline/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attemptId: item.attemptId,
            idempotencyKey: item.idempotencyKey,
            lease: item.lease,
            answers: item.answers,
            startedAt: item.startedAt,
            submittedAt: item.submittedAt,
            monotonicDurationSeconds: item.monotonicDurationSeconds,
            clockDriftSeconds: item.clockDriftSeconds,
            clientSuspiciousFlags: item.suspiciousFlags,
            violationCount: item.violationCount,
            violationLogs: item.violationLogs,
          }),
        });

        const json = await res.json();

        if (res.ok && json.success && json.data?.submission) {
          const gradedSub = json.data.submission as StudentSubmission;
          const syncedAtIso = gradedSub.syncedAt || new Date().toISOString();

          // Acknowledge locally ONLY after confirmed server response
          await putOfflineSyncQueueItem({
            ...item,
            status: 'synced',
            lastAttemptAt: attemptTime,
            lastError: null,
            serverSubmissionId: gradedSub.id,
            syncedAt: syncedAtIso,
          });

          await deleteOfflineActiveAttempt(item.studentId, item.examId);

          const pkgRecord = await getOfflinePackageRecord(
            item.studentId,
            item.examId
          );
          if (pkgRecord) {
            await putOfflinePackageRecord({
              ...pkgRecord,
              status: 'synced',
            });
          }

          // Mirror graded result to localStorage report cache so /report/[id] renders immediately
          if (typeof localStorage !== 'undefined') {
            try {
              const existing: StudentSubmission[] = JSON.parse(
                localStorage.getItem('cbt_all_submissions') || '[]'
              );
              const nextSubs = [
                gradedSub,
                ...existing.filter(
                  (s) =>
                    s.id !== gradedSub.id &&
                    s.idempotencyKey !== gradedSub.idempotencyKey
                ),
              ];
              localStorage.setItem('cbt_all_submissions', JSON.stringify(nextSubs));
              localStorage.setItem('cbt_latest_submission', JSON.stringify(gradedSub));
            } catch {}
          }

          submissions.push(gradedSub);
          syncedCount += 1;
        } else {
          failedCount += 1;
          await putOfflineSyncQueueItem({
            ...item,
            status: 'failed',
            retryCount: item.retryCount + 1,
            lastAttemptAt: attemptTime,
            lastError:
              json?.message || `Server menolak sinkronisasi (HTTP ${res.status}).`,
          });
        }
      } catch {
        failedCount += 1;
        await putOfflineSyncQueueItem({
          ...item,
          status: 'pending_sync',
          retryCount: item.retryCount + 1,
          lastAttemptAt: attemptTime,
          lastError:
            'Jaringan terputus saat pengiriman. Jawaban tetap aman di IndexedDB dan akan dicoba kembali otomatis.',
        });
      }
    }

    const refreshed = await listOfflineSyncQueueItems(options?.studentId);
    const remaining = refreshed.filter(
      (i) => i.status === 'pending_sync' || i.status === 'failed'
    ).length;
    broadcastOfflineQueueState({ pendingCount: remaining, syncing: false });

    return { syncedCount, failedCount, submissions };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}
