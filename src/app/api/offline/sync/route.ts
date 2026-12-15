import { NextResponse } from 'next/server';
import {
  processOfflineSyncSubmission,
  type OfflineSyncSubmissionInput,
} from '@/lib/offline/leaseServer';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as OfflineSyncSubmissionInput;
    const result = processOfflineSyncSubmission(body);

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          code: result.code,
          message: result.error,
        },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        duplicate: result.duplicate,
        data: {
          submission: result.submission,
          suspiciousFlags: result.suspiciousFlags,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: 'Gagal memproses sinkronisasi lembar jawaban offline.',
      },
      { status: 500 }
    );
  }
}
