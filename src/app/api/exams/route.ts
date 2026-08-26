import { NextResponse } from 'next/server';
import { INITIAL_EXAM } from '@/lib/store';
import { Exam } from '@/lib/types';

// In-memory runtime state for server routes
let currentExam: Exam = { ...INITIAL_EXAM };

export async function GET() {
  return NextResponse.json({
    success: true,
    data: currentExam,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body || !body.questions) {
      return NextResponse.json(
        { success: false, message: 'Invalid exam payload' },
        { status: 400 }
      );
    }

    currentExam = {
      ...body,
      updatedAt: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      message: 'Exam updated successfully',
      data: currentExam,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message },
      { status: 500 }
    );
  }
}
