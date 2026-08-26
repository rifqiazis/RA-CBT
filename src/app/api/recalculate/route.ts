import { NextResponse } from 'next/server';
import { INITIAL_EXAM, INITIAL_SUBMISSIONS } from '@/lib/store';
import { Exam, StudentSubmission } from '@/lib/types';
import { recalculateAllSubmissions } from '@/lib/analytics';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const exam: Exam = body.exam || INITIAL_EXAM;
    const submissions: StudentSubmission[] = body.submissions || INITIAL_SUBMISSIONS;

    const recalculated = recalculateAllSubmissions(submissions, exam);

    return NextResponse.json({
      success: true,
      message: `Berhasil merevisi dan mengkalkulasi ulang ${recalculated.length} lembar jawaban siswa.`,
      data: recalculated,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message },
      { status: 500 }
    );
  }
}
