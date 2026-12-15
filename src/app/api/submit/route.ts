import { NextResponse } from 'next/server';
import { INITIAL_EXAM } from '@/lib/store';
import type { StudentSubmission } from '@/lib/types';
import { recalculateSubmission } from '@/lib/analytics';
import { getRuntimeStore } from '@/lib/server/runtimeStore';

export async function GET() {
  const store = getRuntimeStore();
  return NextResponse.json({
    success: true,
    data: Array.from(store.submissions.values()),
  });
}

export async function POST(req: Request) {
  try {
    const rawSubmission = (await req.json()) as StudentSubmission;

    if (!rawSubmission || !rawSubmission.studentId) {
      return NextResponse.json(
        { success: false, message: 'Data pengumpulan ujian tidak lengkap.' },
        { status: 400 }
      );
    }

    const store = getRuntimeStore();

    // Idempotency protection
    if (rawSubmission.idempotencyKey) {
      const existingByIdem = Array.from(store.submissions.values()).find(
        (s) => s.idempotencyKey === rawSubmission.idempotencyKey
      );
      if (existingByIdem) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          message: 'Pengumpulan ujian sudah pernah diproses sebelumnya.',
          data: existingByIdem,
        });
      }
    }

    const targetExam = store.exams.get(rawSubmission.examId) ?? INITIAL_EXAM;
    const scoredSubmission = recalculateSubmission(rawSubmission, targetExam);
    scoredSubmission.submissionSource =
      scoredSubmission.submissionSource ?? 'online';

    store.submissions.set(scoredSubmission.id, scoredSubmission);

    // Update Proctor live session monitoring
    const nowIso = new Date().toISOString();
    for (const sess of Array.from(store.sessions.values())) {
      if (sess.examId === targetExam.id) {
        const part = sess.participants.find(
          (p) =>
            p.studentId.toLowerCase() ===
            scoredSubmission.studentId.trim().toLowerCase()
        );
        if (part) {
          part.status =
            scoredSubmission.violationCount >= 2
              ? 'suspicious_activity'
              : 'submitted';
          part.startedAt = scoredSubmission.startedAt;
          part.submittedAt = scoredSubmission.submittedAt;
          part.remainingSeconds = 0;
          part.violationCount = scoredSubmission.violationCount;
          part.violationLogs = scoredSubmission.violationLogs;
          part.lastActivityAt = nowIso;
          part.lastHeartbeatAt = nowIso;
          part.lastSyncAt = nowIso;
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Lembar jawaban berhasil dinilai dan disimpan di server.',
      data: scoredSubmission,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message: err instanceof Error ? err.message : 'Gagal menilai pengumpulan.',
      },
      { status: 500 }
    );
  }
}
