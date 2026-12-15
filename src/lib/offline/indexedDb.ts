import type {
  OfflineAuthorizationLease,
  OfflineExamLifecycleState,
  StudentAnswer,
  StudentSafeOfflinePackage,
  SupportedImageMimeType,
  ViolationLog,
} from '@/lib/types';

export const OFFLINE_DB_NAME = 'ra_cbt_offline_v1';
export const OFFLINE_DB_VERSION = 1;

export interface StoredOfflinePackageRecord {
  cacheKey: string; // `${studentId}::${examId}`
  studentId: string;
  examId: string;
  pkg: StudentSafeOfflinePackage;
  status: OfflineExamLifecycleState;
  verifiedAt: string;
}

export interface StoredOfflineAssetRecord {
  assetId: string;
  examId: string;
  mimeType: SupportedImageMimeType;
  byteSize: number;
  sha256Checksum: string;
  bytes: Uint8Array;
  savedAt: string;
}

export interface StoredOfflineActiveAttempt {
  attemptKey: string; // `${studentId}::${examId}`
  attemptId: string;
  idempotencyKey: string;
  studentId: string;
  examId: string;
  lease: OfflineAuthorizationLease;
  startedAt: string;
  lastSavedWallClockMs: number;
  accumulatedElapsedSeconds: number;
  clockDriftSeconds: number;
  suspiciousFlags: string[];
  currentIndex: number;
  answers: Record<string, StudentAnswer>;
  violationCount: number;
  violationLogs: ViolationLog[];
  status: 'in_progress' | 'submitted_local' | 'synced';
}

export interface StoredOfflineSyncQueueItem {
  idempotencyKey: string;
  attemptId: string;
  examId: string;
  examTitle: string;
  packageCode: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  lease: OfflineAuthorizationLease;
  answers: Record<string, StudentAnswer>;
  startedAt: string;
  submittedAt: string;
  monotonicDurationSeconds: number;
  clockDriftSeconds: number;
  suspiciousFlags: string[];
  violationCount: number;
  violationLogs: ViolationLog[];
  status: 'pending_sync' | 'syncing' | 'synced' | 'failed';
  retryCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  serverSubmissionId: string | null;
  syncedAt: string | null;
}

export function makeStudentExamKey(studentId: string, examId: string): string {
  return `${studentId.trim().toLowerCase()}::${examId.trim()}`;
}

export function openOfflineDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia pada lingkungan ini.'));
      return;
    }

    const request = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('packages')) {
        const pkgStore = db.createObjectStore('packages', { keyPath: 'cacheKey' });
        pkgStore.createIndex('by_student', 'studentId', { unique: false });
      }
      if (!db.objectStoreNames.contains('assets')) {
        const assetStore = db.createObjectStore('assets', { keyPath: 'assetId' });
        assetStore.createIndex('by_exam', 'examId', { unique: false });
      }
      if (!db.objectStoreNames.contains('attempts')) {
        const attemptStore = db.createObjectStore('attempts', {
          keyPath: 'attemptKey',
        });
        attemptStore.createIndex('by_student', 'studentId', { unique: false });
      }
      if (!db.objectStoreNames.contains('sync_queue')) {
        const queueStore = db.createObjectStore('sync_queue', {
          keyPath: 'idempotencyKey',
        });
        queueStore.createIndex('by_status', 'status', { unique: false });
        queueStore.createIndex('by_student', 'studentId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Gagal membuka IndexedDB ujian offline.'));
  });
}

async function runTx<T>(
  storeName: 'packages' | 'assets' | 'attempts' | 'sync_queue',
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openOfflineDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = operation(store);

    let resultValue: T;
    req.onsuccess = () => {
      resultValue = req.result;
    };
    req.onerror = () => reject(req.error ?? new Error('Operasi IndexedDB gagal.'));
    tx.oncomplete = () => {
      db.close();
      resolve(resultValue);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Transaksi IndexedDB gagal.'));
    };
  });
}

export async function putOfflinePackageRecord(
  record: StoredOfflinePackageRecord
): Promise<void> {
  await runTx('packages', 'readwrite', (s) => s.put(record));
}

export async function getOfflinePackageRecord(
  studentId: string,
  examId: string
): Promise<StoredOfflinePackageRecord | null> {
  const key = makeStudentExamKey(studentId, examId);
  const res = await runTx<StoredOfflinePackageRecord | undefined>(
    'packages',
    'readonly',
    (s) => s.get(key)
  );
  return res ?? null;
}

export async function listOfflinePackagesForStudent(
  studentId?: string
): Promise<StoredOfflinePackageRecord[]> {
  const all = await runTx<StoredOfflinePackageRecord[]>('packages', 'readonly', (s) =>
    s.getAll()
  );
  if (!studentId) return all ?? [];
  const norm = studentId.trim().toLowerCase();
  return (all ?? []).filter((r) => r.studentId.trim().toLowerCase() === norm);
}

export async function putOfflineAssetRecord(
  record: StoredOfflineAssetRecord
): Promise<void> {
  await runTx('assets', 'readwrite', (s) => s.put(record));
}

export async function getOfflineAssetRecord(
  assetId: string
): Promise<StoredOfflineAssetRecord | null> {
  const res = await runTx<StoredOfflineAssetRecord | undefined>(
    'assets',
    'readonly',
    (s) => s.get(assetId)
  );
  return res ?? null;
}

export async function deleteOfflineAssetRecord(assetId: string): Promise<void> {
  await runTx('assets', 'readwrite', (s) => s.delete(assetId));
}

export async function getOfflineAssetsForExam(
  examId: string
): Promise<StoredOfflineAssetRecord[]> {
  const all = await runTx<StoredOfflineAssetRecord[]>('assets', 'readonly', (s) =>
    s.getAll()
  );
  return (all ?? []).filter((a) => a.examId === examId);
}

export async function putOfflineActiveAttempt(
  attempt: StoredOfflineActiveAttempt
): Promise<void> {
  await runTx('attempts', 'readwrite', (s) => s.put(attempt));
}

export async function getOfflineActiveAttempt(
  studentId: string,
  examId: string
): Promise<StoredOfflineActiveAttempt | null> {
  const key = makeStudentExamKey(studentId, examId);
  const res = await runTx<StoredOfflineActiveAttempt | undefined>(
    'attempts',
    'readonly',
    (s) => s.get(key)
  );
  return res ?? null;
}

export async function deleteOfflineActiveAttempt(
  studentId: string,
  examId: string
): Promise<void> {
  const key = makeStudentExamKey(studentId, examId);
  await runTx('attempts', 'readwrite', (s) => s.delete(key));
}

export async function putOfflineSyncQueueItem(
  item: StoredOfflineSyncQueueItem
): Promise<void> {
  await runTx('sync_queue', 'readwrite', (s) => s.put(item));
}

export async function getOfflineSyncQueueItem(
  idempotencyKey: string
): Promise<StoredOfflineSyncQueueItem | null> {
  const res = await runTx<StoredOfflineSyncQueueItem | undefined>(
    'sync_queue',
    'readonly',
    (s) => s.get(idempotencyKey)
  );
  return res ?? null;
}

export async function listOfflineSyncQueueItems(
  studentId?: string
): Promise<StoredOfflineSyncQueueItem[]> {
  const all = await runTx<StoredOfflineSyncQueueItem[]>(
    'sync_queue',
    'readonly',
    (s) => s.getAll()
  );
  const items = (all ?? []).sort((a, b) =>
    b.submittedAt.localeCompare(a.submittedAt)
  );
  if (!studentId) return items;
  const norm = studentId.trim().toLowerCase();
  return items.filter((i) => i.studentId.trim().toLowerCase() === norm);
}
