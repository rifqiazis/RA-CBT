import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateQuestionImageBytes } from '@/lib/assets/validation';
import { DEFAULT_SCHOOL_A, DEFAULT_SCHOOL_B } from '@/lib/store';
import {
  storeRuntimeQuestionAsset,
  verifySignedQuestionAssetUrl,
} from '@/lib/assets/storage';
import {
  getRuntimeStore,
  getTenantProctorSessions,
  toStudentSafeQuestions,
} from '@/lib/server/runtimeStore';
import {
  issueOfflinePackageForStudent,
  processOfflineSyncSubmission,
} from '@/lib/offline/leaseServer';
import {
  prepareExamPackageForOffline,
  verifyLocalPackageReadyToStart,
} from '@/lib/offline/packageManager';
import {
  enqueueLocalSubmissionForSync,
  evaluateClockDeltaAnomaly,
  persistOfflineAttemptProgress,
  startOrResumeOfflineAttempt,
  synchronizePendingOfflineQueue,
} from '@/lib/offline/syncEngine';
import {
  deleteOfflineAssetRecord,
  getOfflineActiveAttempt,
  listOfflineSyncQueueItems,
} from '@/lib/offline/indexedDb';

/**
 * Generates a valid minimal 1x1 RGB PNG binary buffer for deterministic image testing.
 */
function createValidPngBytes(): Uint8Array {
  return Uint8Array.from(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
      'base64'
    )
  );
}

test('Image Asset Validation: verifies binary PNG/JPEG/WebP signatures, dimensions, MIME match, and size limits', async () => {
  const pngBytes = createValidPngBytes();
  const validRes = await validateQuestionImageBytes({
    bytes: pngBytes,
    declaredMimeType: 'image/png',
  });

  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.equal(validRes.meta.mimeType, 'image/png');
    assert.equal(validRes.meta.width, 1);
    assert.equal(validRes.meta.height, 1);
    assert.equal(validRes.meta.sha256Checksum.length, 64);
  }

  // Spoofed executable/script bytes claiming to be image/png -> REJECTED
  const spoofedRes = await validateQuestionImageBytes({
    bytes: new TextEncoder().encode('<script>alert(1)</script>'),
    declaredMimeType: 'image/png',
  });
  assert.equal(spoofedRes.ok, false);

  // MIME mismatch (valid PNG bytes declared as image/webp) -> REJECTED
  const mismatchRes = await validateQuestionImageBytes({
    bytes: pngBytes,
    declaredMimeType: 'image/webp',
  });
  assert.equal(mismatchRes.ok, false);

  // Oversized image -> REJECTED
  const oversizedRes = await validateQuestionImageBytes({
    bytes: pngBytes,
    declaredMimeType: 'image/png',
    maxSizeBytes: 20,
  });
  assert.equal(oversizedRes.ok, false);
});

test('TESTS #1, #2, #13: Student payloads and Proctor snapshots NEVER contain answer keys or cross-school data', async () => {
  const store = getRuntimeStore();
  const examA = store.exams.get('exam-smp-mat-01');
  assert.ok(examA, 'Expected seeded School A exam');

  // Verify toStudentSafeQuestions strips correctOptionId & explanation
  const safeQuestions = toStudentSafeQuestions(examA);
  const serializedSafe = JSON.stringify(safeQuestions);
  assert.equal(serializedSafe.includes('correctOptionId'), false);
  assert.equal(serializedSafe.includes('correct_option_id'), false);
  assert.equal(serializedSafe.includes('explanation'), false);

  // TEST #13: Server-issued offline package contains ZERO answer keys or explanations
  const issued = await issueOfflinePackageForStudent({
    examId: 'exam-smp-mat-01',
    studentId: '0081234005',
    studentName: 'Rizky Pratama',
    studentClass: 'VIII-A',
    schoolId: DEFAULT_SCHOOL_A.id,
  });
  assert.equal(issued.ok, true);
  if (issued.ok) {
    const pkgJson = JSON.stringify(issued.pkg);
    assert.equal(
      pkgJson.includes('correctOptionId'),
      false,
      'Offline package payload must NEVER contain correctOptionId'
    );
    assert.equal(
      pkgJson.includes('correct_option_id'),
      false,
      'Offline package payload must NEVER contain correct_option_id'
    );
    assert.equal(
      pkgJson.includes('explanation'),
      false,
      'Offline package payload must NEVER contain answer explanations'
    );
  }

  // TEST #1: Student from School B requesting School A exam package is blocked with 403
  const crossTenantIssue = await issueOfflinePackageForStudent({
    examId: 'exam-smp-mat-01',
    studentId: '0079990001',
    studentName: 'Siswa Sekolah B',
    studentClass: 'X-1',
    schoolId: DEFAULT_SCHOOL_B.id,
  });
  assert.equal(crossTenantIssue.ok, false);
  if (!crossTenantIssue.ok) {
    assert.equal(crossTenantIssue.status, 403);
  }

  // TEST #2: Proctor session snapshot contains only operational telemetry, zero answer keys, scoped to schoolId
  const schoolASessions = getTenantProctorSessions(DEFAULT_SCHOOL_A.id);
  assert.ok(schoolASessions.length >= 1);
  assert.equal(
    schoolASessions.every((s) => s.schoolId === DEFAULT_SCHOOL_A.id),
    true,
    'Proctor query for School A must never leak School B sessions'
  );
  assert.equal(JSON.stringify(schoolASessions).includes('correctOptionId'), false);
});

test('TESTS #5, #6, #7, #8, #9, #10, #11: Complete Offline PWA lifecycle — image verification, missing-image block, persistence, interrupted sync recovery, idempotent deduplication, and lease expiration', async () => {
  const store = getRuntimeStore();
  const baseExam = store.exams.get('exam-smp-mat-01');
  assert.ok(baseExam);

  // Attach a real validated PNG image to Question 1 in a dedicated test exam
  const pngBytes = createValidPngBytes();
  const validated = await validateQuestionImageBytes({
    bytes: pngBytes,
    declaredMimeType: 'image/png',
  });
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  const assetId = 'asset-test-offline-png-01';
  const storedAsset = storeRuntimeQuestionAsset({
    asset: {
      id: assetId,
      schoolId: DEFAULT_SCHOOL_A.id,
      questionId: baseExam.questions[0].id,
      optionId: null,
      storageBucket: 'question-assets',
      storagePath: `${DEFAULT_SCHOOL_A.id}/${baseExam.questions[0].id}/diagram.png`,
      mimeType: 'image/png',
      byteSize: validated.meta.byteSize,
      width: validated.meta.width,
      height: validated.meta.height,
      sha256Checksum: validated.meta.sha256Checksum,
      altText: 'Diagram geometri soal nomor 1',
      caption: 'Gambar 1.1 Segitiga',
      placement: 'below_prompt',
      displayOrder: 0,
    },
    bytes: pngBytes,
    actor: {
      userId: 'tch-01',
      name: 'Admin Guru',
      role: 'teacher',
      schoolId: DEFAULT_SCHOOL_A.id,
    },
  });

  // Verify short-lived signed URL verification works and rejects tampered signatures
  const parsedSignedUrl = new URL(storedAsset.url, 'http://localhost:3000');
  assert.equal(
    verifySignedQuestionAssetUrl({
      assetId,
      schoolId: DEFAULT_SCHOOL_A.id,
      expRaw: parsedSignedUrl.searchParams.get('exp'),
      sigRaw: parsedSignedUrl.searchParams.get('sig'),
    }),
    true
  );
  assert.equal(
    verifySignedQuestionAssetUrl({
      assetId,
      schoolId: DEFAULT_SCHOOL_B.id,
      expRaw: parsedSignedUrl.searchParams.get('exp'),
      sigRaw: parsedSignedUrl.searchParams.get('sig'),
    }),
    false,
    'Signed asset URL must reject cross-school tampering'
  );

  const examWithImageId = 'exam-offline-test-with-image';
  store.exams.set(examWithImageId, {
    ...baseExam,
    id: examWithImageId,
    schoolId: DEFAULT_SCHOOL_A.id,
    questions: baseExam.questions.map((q, idx) =>
      idx === 0 ? { ...q, assets: [storedAsset] } : q
    ),
  });

  const student = {
    nisn: '0081234099',
    name: 'Nadia Putri Offline',
    className: 'VIII-A',
    schoolId: DEFAULT_SCHOOL_A.id,
  };

  // ---------------------------------------------------------------------------
  // TEST #10: Missing or corrupted image prevents Offline Ready status!
  // ---------------------------------------------------------------------------
  const missingImageFetch: typeof fetch = async (input) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('/api/offline/package/')) {
      const issued = await issueOfflinePackageForStudent({
        examId: examWithImageId,
        studentId: student.nisn,
        studentName: student.name,
        studentClass: student.className,
        schoolId: student.schoolId,
      });
      return new Response(
        JSON.stringify(
          issued.ok
            ? { success: true, data: issued.pkg }
            : { success: false, message: issued.error }
        ),
        { status: issued.ok ? 200 : issued.status }
      );
    }
    // Simulate HTTP 404 missing image asset
    return new Response('Not Found', { status: 404 });
  };

  const failedPrep = await prepareExamPackageForOffline({
    examId: examWithImageId,
    student,
    fetchImpl: missingImageFetch,
  });
  assert.equal(
    failedPrep.ok,
    false,
    'Missing image asset MUST block Offline Ready status'
  );

  const blockedStart = await verifyLocalPackageReadyToStart({
    studentId: student.nisn,
    examId: examWithImageId,
  });
  assert.equal(blockedStart.ok, false);
  if (!blockedStart.ok) {
    assert.equal(blockedStart.code, 'NOT_PREPARED');
  }

  // ---------------------------------------------------------------------------
  // TEST #5: Successful preparation downloads package + SHA-256 verified image -> starts offline
  // ---------------------------------------------------------------------------
  const healthyPrepFetch: typeof fetch = async (input) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('/api/offline/package/')) {
      const issued = await issueOfflinePackageForStudent({
        examId: examWithImageId,
        studentId: student.nisn,
        studentName: student.name,
        studentClass: student.className,
        schoolId: student.schoolId,
      });
      return new Response(
        JSON.stringify(
          issued.ok
            ? { success: true, data: issued.pkg }
            : { success: false, message: issued.error }
        ),
        { status: issued.ok ? 200 : issued.status }
      );
    }
    if (urlStr.includes(`/api/questions/assets/${assetId}`)) {
      const copy = new Uint8Array(pngBytes.byteLength);
      copy.set(pngBytes);
      return new Response(copy.buffer, {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
    }
    return new Response('Unexpected URL', { status: 500 });
  };

  const readyPrep = await prepareExamPackageForOffline({
    examId: examWithImageId,
    student,
    fetchImpl: healthyPrepFetch,
  });
  assert.equal(readyPrep.ok, true);
  if (!readyPrep.ok) return;
  assert.equal(readyPrep.downloadedAssetsCount, 1);

  // If image is deleted/missing from IndexedDB afterwards, verifyLocalPackageReadyToStart blocks start!
  await deleteOfflineAssetRecord(assetId);
  const missingLocalCheck = await verifyLocalPackageReadyToStart({
    studentId: student.nisn,
    examId: examWithImageId,
  });
  assert.equal(missingLocalCheck.ok, false);
  if (!missingLocalCheck.ok) {
    assert.equal(missingLocalCheck.code, 'MISSING_ASSET');
  }

  // Re-prepare cleanly so all assets are intact in IndexedDB
  const finalPrep = await prepareExamPackageForOffline({
    examId: examWithImageId,
    student,
    fetchImpl: healthyPrepFetch,
  });
  assert.equal(finalPrep.ok, true);
  if (!finalPrep.ok) return;

  const startVerification = await verifyLocalPackageReadyToStart({
    studentId: student.nisn,
    examId: examWithImageId,
  });
  assert.equal(startVerification.ok, true);

  // ---------------------------------------------------------------------------
  // TESTS #6 & #7: Start offline attempt, persist answers across reload & network loss, detect clock drift
  // ---------------------------------------------------------------------------
  const t0 = Date.now();
  const startedAttempt = await startOrResumeOfflineAttempt({
    pkg: finalPrep.pkg,
    nowMs: t0,
  });
  assert.equal(startedAttempt.status, 'in_progress');

  const q1 = baseExam.questions[0];
  const q2 = baseExam.questions[1];

  const answersMap = {
    [q1.id]: {
      questionId: q1.id,
      selectedOptionId: q1.correctOptionId, // Student answers Q1 right
      isDoubt: false,
      answeredAt: new Date(t0 + 15_000).toISOString(),
    },
    [q2.id]: {
      questionId: q2.id,
      selectedOptionId: q2.correctOptionId, // Student answers Q2 right + marks doubtful
      isDoubt: true,
      answeredAt: new Date(t0 + 30_000).toISOString(),
    },
  };

  await persistOfflineAttemptProgress({
    studentId: student.nisn,
    examId: examWithImageId,
    answers: answersMap,
    currentIndex: 1,
    accumulatedElapsedSeconds: 30,
    violationCount: 0,
    violationLogs: [],
    nowMs: t0 + 30_000,
  });

  // Simulate browser refresh while completely offline -> resume restores exact answers & index!
  const resumedAfterReload = await startOrResumeOfflineAttempt({
    pkg: finalPrep.pkg,
    nowMs: t0 + 35_000,
  });
  assert.equal(resumedAfterReload.currentIndex, 1);
  assert.equal(
    resumedAfterReload.answers[q1.id]?.selectedOptionId,
    q1.correctOptionId,
    'Student answers MUST persist across browser reload'
  );
  assert.equal(
    resumedAfterReload.answers[q2.id]?.isDoubt,
    true,
    'Doubtful question flags MUST persist across browser reload'
  );

  // Verify abnormal clock-jump detection
  const clockJump = evaluateClockDeltaAnomaly({
    previousWallClockMs: t0,
    currentWallClockMs: t0 + 600_000, // 10 min wall jump vs 5 sec tick
    expectedTickDeltaMs: 5_000,
  });
  assert.equal(clockJump.anomalous, true);

  // ---------------------------------------------------------------------------
  // TESTS #8 & #9: Offline submission -> Interrupted sync recovery -> Reconnection sync -> Idempotent deduplication
  // ---------------------------------------------------------------------------
  const queued = await enqueueLocalSubmissionForSync({
    pkg: finalPrep.pkg,
    attempt: resumedAfterReload,
    answers: answersMap,
    monotonicDurationSeconds: 180,
    violationCount: 0,
    violationLogs: [],
    submittedAtIso: new Date(t0 + 180_000).toISOString(),
  });
  assert.equal(queued.status, 'pending_sync');

  // 1) Simulate interrupted network during synchronization -> local data MUST remain preserved in IndexedDB!
  const interruptedSync = await synchronizePendingOfflineQueue({
    studentId: student.nisn,
    fetchImpl: async () => {
      throw new Error('ERR_INTERNET_DISCONNECTED');
    },
  });
  assert.equal(interruptedSync.syncedCount, 0);
  assert.equal(interruptedSync.failedCount, 1);

  const preservedQueue = await listOfflineSyncQueueItems(student.nisn);
  assert.equal(preservedQueue.length, 1);
  assert.equal(
    preservedQueue[0].status,
    'pending_sync',
    'Interrupted sync must preserve pending attempt locally for automatic retry'
  );
  assert.equal(preservedQueue[0].retryCount, 1);

  // 2) Reconnect and synchronize against real server processor (`processOfflineSyncSubmission`)
  const connectedSyncFetch: typeof fetch = async (_url, init) => {
    const payload = JSON.parse(String(init?.body ?? '{}'));
    const processed = processOfflineSyncSubmission(payload);
    if (!processed.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          code: processed.code,
          message: processed.error,
        }),
        { status: processed.status }
      );
    }
    return new Response(
      JSON.stringify({
        success: true,
        duplicate: processed.duplicate,
        data: { submission: processed.submission },
      }),
      { status: 200 }
    );
  };

  // Trigger concurrent synchronization calls to prove single-flight + server idempotency protection!
  const [syncRun1, syncRun2] = await Promise.all([
    synchronizePendingOfflineQueue({
      studentId: student.nisn,
      fetchImpl: connectedSyncFetch,
    }),
    synchronizePendingOfflineQueue({
      studentId: student.nisn,
      fetchImpl: connectedSyncFetch,
    }),
  ]);

  assert.equal(syncRun1.syncedCount, 1);
  assert.equal(syncRun2.syncedCount, 1);
  assert.ok(syncRun1.submissions[0].totalScore > 0, 'Server must compute real score');
  assert.equal(syncRun1.submissions[0].submissionSource, 'offline_synced');

  // Active local draft is cleaned up after confirmed sync while sync history record stays `synced`
  const postSyncActive = await getOfflineActiveAttempt(student.nisn, examWithImageId);
  assert.equal(postSyncActive, null);

  const syncedHistory = await listOfflineSyncQueueItems(student.nisn);
  assert.equal(syncedHistory[0].status, 'synced');

  // TEST #9: Direct duplicate replay with identical idempotencyKey MUST return duplicate: true and NEVER create a 2nd submission!
  const subsBeforeReplay = Array.from(store.submissions.values()).filter(
    (s) => s.examId === examWithImageId && s.studentId === student.nisn
  ).length;
  assert.equal(subsBeforeReplay, 1);

  const duplicateReplay = processOfflineSyncSubmission({
    attemptId: 'sub_off_duplicate_replay_attempt',
    idempotencyKey: queued.idempotencyKey,
    lease: queued.lease,
    answers: answersMap,
    startedAt: queued.startedAt,
    submittedAt: queued.submittedAt,
    monotonicDurationSeconds: 180,
    violationCount: 0,
    violationLogs: [],
  });
  assert.equal(duplicateReplay.ok, true);
  if (duplicateReplay.ok) {
    assert.equal(duplicateReplay.duplicate, true);
    assert.equal(duplicateReplay.submission.id, syncRun1.submissions[0].id);
  }

  const subsAfterReplay = Array.from(store.submissions.values()).filter(
    (s) => s.examId === examWithImageId && s.studentId === student.nisn
  ).length;
  assert.equal(
    subsAfterReplay,
    1,
    'Duplicate synchronization must NEVER create duplicate submission rows'
  );

  // ---------------------------------------------------------------------------
  // TEST #11: Expired offline authorization lease is rejected with 410 LEASE_EXPIRED
  // ---------------------------------------------------------------------------
  const shortLeaseIssued = await issueOfflinePackageForStudent({
    examId: examWithImageId,
    studentId: student.nisn,
    studentName: student.name,
    studentClass: student.className,
    schoolId: student.schoolId,
    nowMs: t0,
    leaseTtlMs: 60_000, // 1 minute lease
  });
  assert.equal(shortLeaseIssued.ok, true);
  if (!shortLeaseIssued.ok) return;

  const expiredSyncResult = processOfflineSyncSubmission({
    attemptId: 'sub_off_expired_01',
    idempotencyKey: shortLeaseIssued.pkg.lease.idempotencyKey,
    lease: shortLeaseIssued.pkg.lease,
    answers: {},
    startedAt: new Date(t0 + 5_000).toISOString(),
    submittedAt: new Date(t0 + 120_000).toISOString(), // Submitted AFTER expiresAt
    monotonicDurationSeconds: 115,
    violationCount: 0,
    violationLogs: [],
    nowMs: t0 + 130_000,
  });
  assert.equal(expiredSyncResult.ok, false);
  if (!expiredSyncResult.ok) {
    assert.equal(expiredSyncResult.status, 410);
    assert.equal(expiredSyncResult.code, 'LEASE_EXPIRED');
  }
});
