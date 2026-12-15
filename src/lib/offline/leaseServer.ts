import crypto from 'node:crypto';
import { DEFAULT_SCHOOL_A } from '@/lib/store';
import { recalculateSubmission } from '@/lib/analytics';
import { createSignedQuestionAssetUrl } from '@/lib/assets/storage';
import {
  appendRuntimeAuditLog,
  getRuntimeStore,
  toStudentSafeQuestions,
} from '@/lib/server/runtimeStore';
import {
  assertNoAnswerKeysInStudentPayload,
  computeStudentSafePayloadHash,
} from '@/lib/offline/crypto';
import type {
  Exam,
  OfflineAuthorizationLease,
  StudentAnswer,
  StudentSafeOfflinePackage,
  StudentSubmission,
  ViolationLog,
} from '@/lib/types';

const SIGNING_SECRET_FALLBACK = 'ra-cbt-dev-ephemeral-signing-secret-change-in-prod';
export const DEFAULT_OFFLINE_LEASE_TTL_HOURS = 12;

function getOfflineSigningSecret(): string {
  return process.env.RA_CBT_OFFLINE_SIGNING_SECRET || SIGNING_SECRET_FALLBACK;
}

export function signOfflineLeaseHmac(
  lease: Omit<OfflineAuthorizationLease, 'signature'>
): string {
  const canonical = [
    lease.leaseId,
    lease.schoolId,
    lease.examId,
    String(lease.packageVersion),
    lease.packageSha256,
    lease.studentId,
    String(lease.attemptNumber),
    String(lease.maxAttempts),
    lease.issuedAt,
    lease.expiresAt,
    lease.idempotencyKey,
  ].join('|');

  return crypto
    .createHmac('sha256', getOfflineSigningSecret())
    .update(canonical)
    .digest('hex');
}

export function verifyOfflineLeaseHmac(lease: OfflineAuthorizationLease): boolean {
  const expected = signOfflineLeaseHmac(lease);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(lease.signature || '', 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function issueOfflinePackageForStudent(params: {
  examId: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  schoolId?: string;
  leaseTtlMs?: number;
  nowMs?: number;
}): Promise<
  | { ok: true; pkg: StudentSafeOfflinePackage }
  | { ok: false; status: number; error: string }
> {
  const store = getRuntimeStore();
  const exam: Exam | undefined = store.exams.get(params.examId);

  if (!exam) {
    return {
      ok: false,
      status: 404,
      error: 'Paket soal ujian tidak ditemukan di server.',
    };
  }

  const schoolId = exam.schoolId || params.schoolId || DEFAULT_SCHOOL_A.id;
  if (params.schoolId && params.schoolId !== schoolId) {
    return {
      ok: false,
      status: 403,
      error: 'Isolasi tenant: siswa tidak terdaftar pada sekolah pemilik ujian ini.',
    };
  }

  const cleanStudentId = params.studentId.trim();
  if (!cleanStudentId) {
    return { ok: false, status: 401, error: 'Identitas siswa wajib diverifikasi.' };
  }

  // Enforce attempt limit (maxAttempts, default 2)
  const maxAttempts = exam.settings.maxAttempts ?? 2;
  const completedAttempts = Array.from(store.submissions.values()).filter(
    (sub) =>
      sub.examId === exam.id &&
      sub.studentId.trim().toLowerCase() === cleanStudentId.toLowerCase()
  ).length;

  if (completedAttempts >= maxAttempts) {
    return {
      ok: false,
      status: 403,
      error: `Batas kesempatan mengerjakan paket soal ini telah habis (${completedAttempts}/${maxAttempts}).`,
    };
  }

  const attemptNumber = completedAttempts + 1;
  const version = 1;

  // Build student-safe questions with fresh signed asset URLs (NO answer keys or explanations!)
  const safeQuestions = toStudentSafeQuestions(exam).map((q) => ({
    ...q,
    assets: q.assets.map((asset) => ({
      ...asset,
      url: createSignedQuestionAssetUrl(asset.id, schoolId, 6 * 3600),
    })),
  }));

  const payloadSha256 = await computeStudentSafePayloadHash({
    examId: exam.id,
    version,
    durationMinutes: exam.durationMinutes,
    passingScore: exam.passingScore,
    questions: safeQuestions,
  });

  const now = params.nowMs ?? Date.now();
  const ttlMs =
    params.leaseTtlMs ?? DEFAULT_OFFLINE_LEASE_TTL_HOURS * 60 * 60 * 1000;
  const issuedAt = new Date(now).toISOString();
  const expiresAt = new Date(now + ttlMs).toISOString();
  const leaseId = globalThis.crypto.randomUUID();
  const idempotencyKey = `idem_${exam.id}_${cleanStudentId}_att${attemptNumber}_${leaseId.slice(0, 8)}`;

  const unsignedLease: Omit<OfflineAuthorizationLease, 'signature'> = {
    leaseId,
    schoolId,
    examId: exam.id,
    packageVersion: version,
    packageSha256: payloadSha256,
    studentId: cleanStudentId,
    studentName: params.studentName.trim() || 'Peserta Ujian',
    studentClass: params.studentClass.trim() || 'VIII',
    attemptNumber,
    maxAttempts,
    issuedAt,
    expiresAt,
    idempotencyKey,
  };

  const lease: OfflineAuthorizationLease = {
    ...unsignedLease,
    signature: signOfflineLeaseHmac(unsignedLease),
  };

  const requiredAssets = safeQuestions.flatMap((q) =>
    q.assets.map((asset) => ({
      assetId: asset.id,
      questionId: q.id,
      optionId: asset.optionId ?? null,
      downloadUrl: asset.url || createSignedQuestionAssetUrl(asset.id, schoolId, 6 * 3600),
      mimeType: asset.mimeType,
      byteSize: asset.byteSize,
      sha256Checksum: asset.sha256Checksum,
      altText: asset.altText,
      caption: asset.caption ?? null,
      placement: asset.placement,
    }))
  );

  const pkg: StudentSafeOfflinePackage = {
    packageId: `pkg_${exam.id}_v${version}`,
    schoolId,
    examId: exam.id,
    packageCode: exam.packageCode,
    version,
    title: exam.title,
    subject: exam.subject,
    grade: exam.grade,
    durationMinutes: exam.durationMinutes,
    passingScore: exam.passingScore,
    instructions: [
      `Paket ini berlaku untuk Kesempatan ke-${attemptNumber} dari maksimal ${maxAttempts} percobaan.`,
      `Durasi pengerjaan adalah ${exam.durationMinutes} menit sejak tombol Mulai ditekan.`,
      'Seluruh jawaban tersimpan lokal di IndexedDB dan dapat dikumpulkan tanpa internet.',
      'Penilaian akhir dilakukan sepenuhnya oleh server menggunakan kunci jawaban server setelah sinkronisasi.',
    ],
    settings: {
      shuffleQuestions: exam.settings.shuffleQuestions,
      shuffleOptions: exam.settings.shuffleOptions,
      strictLockdown: exam.settings.strictLockdown,
      maxViolationCount: exam.settings.maxViolationCount,
      maxAttempts,
    },
    questions: safeQuestions,
    requiredAssets,
    payloadSha256,
    preparedAt: issuedAt,
    lease,
  };

  // Defense-in-depth runtime verification that NO answer key leaked into pkg
  assertNoAnswerKeysInStudentPayload(pkg);

  store.offlineLeasesByIdempotency.set(idempotencyKey, {
    leaseId,
    schoolId,
    examId: exam.id,
    studentId: cleanStudentId,
    studentName: lease.studentName,
    studentClass: lease.studentClass,
    attemptNumber,
    idempotencyKey,
    signature: lease.signature,
    expiresAt,
    status: 'prepared',
  });

  // Update matching Proctor session participant to 'ready'
  for (const session of Array.from(store.sessions.values())) {
    if (session.schoolId === schoolId && session.examId === exam.id) {
      const part = session.participants.find(
        (p) => p.studentId.toLowerCase() === cleanStudentId.toLowerCase()
      );
      if (part && part.status === 'not_started') {
        part.status = 'ready';
        part.attendance = part.attendance === 'unknown' ? 'present' : part.attendance;
        part.lastActivityAt = issuedAt;
        part.lastHeartbeatAt = issuedAt;
      }
    }
  }

  return { ok: true, pkg };
}

export interface OfflineSyncSubmissionInput {
  attemptId: string;
  idempotencyKey: string;
  lease: OfflineAuthorizationLease;
  answers: Record<string, StudentAnswer>;
  startedAt: string;
  submittedAt: string;
  monotonicDurationSeconds: number;
  clockDriftSeconds?: number;
  clientSuspiciousFlags?: string[];
  violationCount: number;
  violationLogs: ViolationLog[];
  nowMs?: number;
}

export type OfflineSyncProcessResult =
  | {
      ok: true;
      duplicate: boolean;
      submission: StudentSubmission;
      suspiciousFlags: string[];
    }
  | {
      ok: false;
      status: number;
      code: 'INVALID_SIGNATURE' | 'LEASE_EXPIRED' | 'EXAM_NOT_FOUND' | 'ATTEMPT_LIMIT_EXCEEDED' | 'INVALID_PAYLOAD';
      error: string;
    };

export function processOfflineSyncSubmission(
  input: OfflineSyncSubmissionInput
): OfflineSyncProcessResult {
  const store = getRuntimeStore();

  if (!input.lease || !input.idempotencyKey || typeof input.answers !== 'object') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PAYLOAD',
      error: 'Payload sinkronisasi tidak lengkap.',
    };
  }

  // 1. Cryptographically verify server-issued lease signature
  if (
    input.lease.idempotencyKey !== input.idempotencyKey ||
    !verifyOfflineLeaseHmac(input.lease)
  ) {
    return {
      ok: false,
      status: 403,
      code: 'INVALID_SIGNATURE',
      error: 'Otorisasi paket offline tidak sah atau tanda tangan integritas telah berubah.',
    };
  }

  // 2. Idempotency check: if already synchronized, return existing submission without duplicating!
  const existingLease = store.offlineLeasesByIdempotency.get(input.idempotencyKey);
  if (existingLease?.status === 'synced' && existingLease.syncedSubmissionId) {
    const existingSub = store.submissions.get(existingLease.syncedSubmissionId);
    if (existingSub) {
      return {
        ok: true,
        duplicate: true,
        submission: existingSub,
        suspiciousFlags: existingSub.suspiciousFlags ?? [],
      };
    }
  }

  const exam = store.exams.get(input.lease.examId);
  if (!exam) {
    return {
      ok: false,
      status: 404,
      code: 'EXAM_NOT_FOUND',
      error: 'Paket soal tujuan sinkronisasi tidak ditemukan di server.',
    };
  }

  // 3. Enforce offline lease validity period (reject expired lease authorizations)
  const nowMs = input.nowMs ?? Date.now();
  const expiresMs = new Date(input.lease.expiresAt).getTime();
  const submittedMs = new Date(input.submittedAt).getTime();

  // Check if proctor explicitly authorized rejoin/late sync for this student
  let proctorRejoinAuthorized = false;
  for (const sess of Array.from(store.sessions.values())) {
    if (sess.schoolId === input.lease.schoolId && sess.examId === exam.id) {
      const p = sess.participants.find(
        (item) => item.studentId.toLowerCase() === input.lease.studentId.toLowerCase()
      );
      if (p?.rejoinAuthorized) proctorRejoinAuthorized = true;
    }
  }

  if (
    !proctorRejoinAuthorized &&
    (Number.isNaN(expiresMs) || nowMs > expiresMs || (!Number.isNaN(submittedMs) && submittedMs > expiresMs))
  ) {
    if (existingLease) {
      existingLease.status = 'expired';
    }
    appendRuntimeAuditLog({
      schoolId: input.lease.schoolId,
      sessionId: null,
      actorId: input.lease.studentId,
      actorName: input.lease.studentName,
      actorRole: 'student_offline_sync',
      action: 'offline_sync.rejected_expired',
      resourceType: 'offline_attempt_lease',
      resourceId: input.lease.leaseId,
      metadata: { expiresAt: input.lease.expiresAt, syncedAt: new Date(nowMs).toISOString() },
    });

    return {
      ok: false,
      status: 410,
      code: 'LEASE_EXPIRED',
      error:
        'Masa berlaku otorisasi paket offline telah kedaluwarsa. Hubungi Proktor ruang ujian untuk verifikasi & otorisasi.',
    };
  }

  // 4. Enforce maxAttempts on server (protecting against concurrent online + offline attempts)
  const maxAttempts = exam.settings.maxAttempts ?? 2;
  const completedAttempts = Array.from(store.submissions.values()).filter(
    (s) =>
      s.examId === exam.id &&
      s.studentId.toLowerCase() === input.lease.studentId.toLowerCase() &&
      s.idempotencyKey !== input.idempotencyKey
  ).length;

  if (completedAttempts >= maxAttempts) {
    return {
      ok: false,
      status: 409,
      code: 'ATTEMPT_LIMIT_EXCEEDED',
      error: `Sinkronisasi ditolak: akun siswa telah mencapai batas ${maxAttempts} percobaan di server.`,
    };
  }

  // 5. Detect abnormal clock changes & duration anomalies
  const suspiciousFlags = new Set<string>(input.clientSuspiciousFlags ?? []);
  const startedMs = new Date(input.startedAt).getTime();
  const wallDurationSec =
    !Number.isNaN(startedMs) && !Number.isNaN(submittedMs)
      ? Math.round((submittedMs - startedMs) / 1000)
      : input.monotonicDurationSeconds;

  const driftSec = Math.abs(
    (input.clockDriftSeconds ?? 0) ||
      wallDurationSec - Math.round(input.monotonicDurationSeconds)
  );

  if (driftSec > 120 || wallDurationSec < 0) {
    suspiciousFlags.add('abnormal_clock_change_detected');
  }

  if (input.monotonicDurationSeconds > exam.durationMinutes * 60 + 180) {
    suspiciousFlags.add('offline_duration_exceeded_limit');
  }

  const effectiveDurationSeconds = Math.max(
    1,
    Math.round(input.monotonicDurationSeconds || wallDurationSec || 60)
  );

  // 6. Grade strictly on the server against server-side answer keys!
  const syncedIso = new Date(nowMs).toISOString();
  const ungradedSubmission: StudentSubmission = {
    id: input.attemptId || `sub_off_${Date.now()}`,
    schoolId: input.lease.schoolId,
    examId: exam.id,
    studentId: input.lease.studentId,
    studentName: input.lease.studentName,
    studentClass: input.lease.studentClass,
    attemptNumber: completedAttempts + 1,
    idempotencyKey: input.idempotencyKey,
    submissionSource: 'offline_synced',
    clockDriftSeconds: driftSec,
    suspiciousFlags: Array.from(suspiciousFlags),
    startedAt: input.startedAt,
    submittedAt: input.submittedAt,
    syncedAt: syncedIso,
    durationSpentSeconds: effectiveDurationSeconds,
    answers: input.answers,
    totalScore: 0,
    maxPossibleScore: 0,
    scorePercentage: 0,
    isPassed: false,
    violationCount: input.violationCount,
    violationLogs: input.violationLogs ?? [],
    topicScores: {},
  };

  const graded = recalculateSubmission(ungradedSubmission, exam);
  store.submissions.set(graded.id, graded);

  store.offlineLeasesByIdempotency.set(input.idempotencyKey, {
    leaseId: input.lease.leaseId,
    schoolId: input.lease.schoolId,
    examId: exam.id,
    studentId: input.lease.studentId,
    studentName: input.lease.studentName,
    studentClass: input.lease.studentClass,
    attemptNumber: graded.attemptNumber ?? 1,
    idempotencyKey: input.idempotencyKey,
    signature: input.lease.signature,
    expiresAt: input.lease.expiresAt,
    status: 'synced',
    syncedSubmissionId: graded.id,
  });

  // 7. Update Proctor live monitoring row
  const hasSuspicious = suspiciousFlags.size > 0 || graded.violationCount >= 2;
  for (const sess of Array.from(store.sessions.values())) {
    if (sess.schoolId === input.lease.schoolId && sess.examId === exam.id) {
      const part = sess.participants.find(
        (p) => p.studentId.toLowerCase() === input.lease.studentId.toLowerCase()
      );
      if (part) {
        part.status = hasSuspicious ? 'suspicious_activity' : 'synced';
        part.startedAt = graded.startedAt;
        part.submittedAt = graded.submittedAt;
        part.remainingSeconds = 0;
        part.violationCount = graded.violationCount;
        part.violationLogs = graded.violationLogs;
        part.lastActivityAt = syncedIso;
        part.lastHeartbeatAt = syncedIso;
        part.lastSyncAt = syncedIso;
        part.syncError = null;
      }
    }
  }

  appendRuntimeAuditLog({
    schoolId: input.lease.schoolId,
    sessionId: null,
    actorId: input.lease.studentId,
    actorName: input.lease.studentName,
    actorRole: 'student_offline_sync',
    action: 'offline_sync.completed',
    resourceType: 'exam_attempt',
    resourceId: graded.id,
    metadata: {
      examId: exam.id,
      scorePercentage: graded.scorePercentage,
      clockDriftSeconds: driftSec,
      suspiciousFlags: Array.from(suspiciousFlags),
    },
  });

  return {
    ok: true,
    duplicate: false,
    submission: graded,
    suspiciousFlags: Array.from(suspiciousFlags),
  };
}
