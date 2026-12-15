import { NextResponse } from 'next/server';
import { issueOfflinePackageForStudent } from '@/lib/offline/leaseServer';

interface RouteContext {
  params: Promise<{ examId: string }>;
}

export async function POST(req: Request, context: RouteContext) {
  try {
    const { examId } = await context.params;
    const body = (await req.json()) as {
      studentId?: string;
      studentName?: string;
      studentClass?: string;
      schoolId?: string;
    };

    const result = await issueOfflinePackageForStudent({
      examId,
      studentId: String(body.studentId ?? ''),
      studentName: String(body.studentName ?? ''),
      studentClass: String(body.studentClass ?? ''),
      schoolId: typeof body.schoolId === 'string' ? body.schoolId : undefined,
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: result.pkg,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'Gagal menerbitkan paket ujian offline.' },
      { status: 500 }
    );
  }
}
