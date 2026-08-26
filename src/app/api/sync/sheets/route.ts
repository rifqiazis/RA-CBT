import { NextResponse } from 'next/server';
import { INITIAL_EXAM, INITIAL_SUBMISSIONS } from '@/lib/store';
import { Exam, StudentSubmission } from '@/lib/types';
import { analyzeExamPsychometrics } from '@/lib/analytics';
import { syncExamToGoogleSheets } from '@/lib/googleSheets';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const exam: Exam = body.exam || INITIAL_EXAM;
    const submissions: StudentSubmission[] = body.submissions || INITIAL_SUBMISSIONS;
    const webhookUrl: string | undefined = body.webhookUrl || process.env.GOOGLE_SHEETS_WEBHOOK_URL;

    const summary = analyzeExamPsychometrics(exam, submissions);
    const syncResult = await syncExamToGoogleSheets(exam, submissions, summary, webhookUrl);

    return NextResponse.json({
      success: syncResult.success,
      message: syncResult.message,
      data: {
        rowsSynced: syncResult.rowsSynced,
        lastSyncedAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message },
      { status: 500 }
    );
  }
}
