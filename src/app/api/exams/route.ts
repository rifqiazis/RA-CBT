import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getRuntimeStore, toStudentSafeQuestions } from '@/lib/server/runtimeStore';
import { verifyRuntimeTeacherAssetActor } from '@/lib/assets/storage';
import type { Exam } from '@/lib/types';

/**
 * Student-safe GET /api/exams:
 * Strips `correctOptionId` and `explanation` from every question by default.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const examId = url.searchParams.get('id');
  const store = getRuntimeStore();

  const allExams = Array.from(store.exams.values());
  const sanitized = allExams.map((exam) => ({
    id: exam.id,
    schoolId: exam.schoolId,
    packageCode: exam.packageCode,
    title: exam.title,
    subject: exam.subject,
    grade: exam.grade,
    status: exam.status,
    durationMinutes: exam.durationMinutes,
    passingScore: exam.passingScore,
    settings: {
      shuffleQuestions: exam.settings.shuffleQuestions,
      shuffleOptions: exam.settings.shuffleOptions,
      strictLockdown: exam.settings.strictLockdown,
      maxViolationCount: exam.settings.maxViolationCount,
      maxAttempts: exam.settings.maxAttempts ?? 2,
      allowOfflineMode: exam.settings.allowOfflineMode ?? true,
    },
    updatedAt: exam.updatedAt,
    questions: toStudentSafeQuestions(exam),
  }));

  if (examId) {
    const found = sanitized.find((e) => e.id === examId);
    if (!found) {
      return NextResponse.json(
        { success: false, message: 'Paket ujian tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, data: found });
  }

  return NextResponse.json({
    success: true,
    data: sanitized,
  });
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const auth = verifyRuntimeTeacherAssetActor({
      actorId: req.headers.get('x-cbt-actor-id'),
      actorUsername: req.headers.get('x-cbt-actor-username'),
      actorRole: req.headers.get('x-cbt-actor-role') || cookieStore.get('cbt_role')?.value,
    });

    if (auth.status !== 'authorized') {
      return NextResponse.json(
        {
          success: false,
          message:
            auth.status === 'unauthorized'
              ? auth.reason
              : 'Hanya Guru atau Admin Sekolah yang dapat memperbarui paket ujian.',
        },
        { status: auth.status === 'unauthenticated' ? 401 : 403 }
      );
    }

    const body = (await req.json()) as Exam;
    if (!body || !body.id || !Array.isArray(body.questions)) {
      return NextResponse.json(
        { success: false, message: 'Format paket soal tidak valid.' },
        { status: 400 }
      );
    }

    const store = getRuntimeStore();
    const existing = store.exams.get(body.id);
    if (existing?.schoolId && existing.schoolId !== auth.actor.schoolId) {
      return NextResponse.json(
        { success: false, message: 'Isolasi tenant: tidak dapat mengubah ujian sekolah lain.' },
        { status: 403 }
      );
    }

    const updatedExam: Exam = {
      ...body,
      schoolId: auth.actor.schoolId,
      updatedAt: new Date().toISOString(),
    };

    store.exams.set(updatedExam.id, updatedExam);

    return NextResponse.json({
      success: true,
      message: 'Paket soal berhasil diperbarui di server.',
      data: { id: updatedExam.id, updatedAt: updatedExam.updatedAt },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'Gagal menyimpan pembaruan paket soal.' },
      { status: 500 }
    );
  }
}
