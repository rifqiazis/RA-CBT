import { NextResponse } from 'next/server';
import { INITIAL_EXAM, INITIAL_SUBMISSIONS } from '@/lib/store';
import { Exam, StudentSubmission } from '@/lib/types';
import { analyzeExamPsychometrics } from '@/lib/analytics';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const exam: Exam = body.exam || INITIAL_EXAM;
    const submissions: StudentSubmission[] = body.submissions || INITIAL_SUBMISSIONS;

    const summary = analyzeExamPsychometrics(exam, submissions);

    return NextResponse.json({
      success: true,
      data: summary,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message },
      { status: 500 }
    );
  }
}
