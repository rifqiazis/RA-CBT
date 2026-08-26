import { NextResponse } from 'next/server';
import { INITIAL_EXAM, INITIAL_SUBMISSIONS } from '@/lib/store';
import { StudentSubmission } from '@/lib/types';
import { recalculateSubmission } from '@/lib/analytics';

let submissionsStore: StudentSubmission[] = [...INITIAL_SUBMISSIONS];

export async function GET() {
  return NextResponse.json({
    success: true,
    data: submissionsStore,
  });
}

export async function POST(req: Request) {
  try {
    const rawSubmission: StudentSubmission = await req.json();

    if (!rawSubmission || !rawSubmission.studentId) {
      return NextResponse.json(
        { success: false, message: 'Invalid submission data' },
        { status: 400 }
      );
    }

    // Accurately grade with weights using server engine
    const scoredSubmission = recalculateSubmission(rawSubmission, INITIAL_EXAM);

    // Save to store
    submissionsStore = [
      scoredSubmission,
      ...submissionsStore.filter((s) => s.id !== scoredSubmission.id),
    ];

    return NextResponse.json({
      success: true,
      message: 'Submission recorded and scored successfully',
      data: scoredSubmission,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message },
      { status: 500 }
    );
  }
}
