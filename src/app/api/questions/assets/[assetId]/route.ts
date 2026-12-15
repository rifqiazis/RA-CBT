import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getRuntimeStore } from '@/lib/server/runtimeStore';
import {
  deleteRuntimeQuestionAsset,
  updateRuntimeQuestionAssetMeta,
  verifyRuntimeTeacherAssetActor,
  verifySignedQuestionAssetUrl,
} from '@/lib/assets/storage';
import type { QuestionAssetPlacement } from '@/lib/types';

interface RouteContext {
  params: Promise<{ assetId: string }>;
}

export async function GET(req: Request, context: RouteContext) {
  const { assetId } = await context.params;
  const url = new URL(req.url);
  const schoolParam = url.searchParams.get('school') || '';
  const expParam = url.searchParams.get('exp');
  const sigParam = url.searchParams.get('sig');

  const store = getRuntimeStore();
  const record = store.assets.get(assetId);
  if (!record) {
    return NextResponse.json(
      { success: false, message: 'Aset gambar tidak ditemukan.' },
      { status: 404 }
    );
  }

  // Verify short-lived HMAC signature bound to (assetId, schoolId, expiry)
  const validSignature = verifySignedQuestionAssetUrl({
    assetId,
    schoolId: schoolParam || record.meta.schoolId,
    expRaw: expParam,
    sigRaw: sigParam,
  });

  if (!validSignature || (schoolParam && schoolParam !== record.meta.schoolId)) {
    return NextResponse.json(
      { success: false, message: 'URL bertanda tangan tidak sah atau telah kedaluwarsa.' },
      { status: 403 }
    );
  }

  const bodyCopy = new Uint8Array(record.bytes.byteLength);
  bodyCopy.set(record.bytes);

  return new NextResponse(bodyCopy.buffer, {
    status: 200,
    headers: {
      'Content-Type': record.meta.mimeType,
      'Content-Length': String(record.bytes.byteLength),
      'Cache-Control': 'private, max-age=300',
      'X-Asset-Sha256': record.meta.sha256Checksum,
    },
  });
}

export async function PATCH(req: Request, context: RouteContext) {
  const { assetId } = await context.params;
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
            : 'Autentikasi pengajar diperlukan.',
      },
      { status: auth.status === 'unauthenticated' ? 401 : 403 }
    );
  }

  const body = (await req.json()) as {
    altText?: string;
    caption?: string | null;
    placement?: QuestionAssetPlacement;
    optionId?: string | null;
    displayOrder?: number;
  };

  const updated = updateRuntimeQuestionAssetMeta({
    assetId,
    schoolId: auth.actor.schoolId,
    altText: body.altText,
    caption: body.caption,
    placement: body.placement,
    optionId: body.optionId,
    displayOrder: body.displayOrder,
  });

  if (!updated) {
    return NextResponse.json(
      { success: false, message: 'Aset tidak ditemukan pada lingkup sekolah Anda.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(req: Request, context: RouteContext) {
  const { assetId } = await context.params;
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
            : 'Autentikasi pengajar diperlukan.',
      },
      { status: auth.status === 'unauthenticated' ? 401 : 403 }
    );
  }

  const deleted = deleteRuntimeQuestionAsset({
    assetId,
    schoolId: auth.actor.schoolId,
    actor: auth.actor,
  });

  if (!deleted) {
    return NextResponse.json(
      { success: false, message: 'Aset tidak ditemukan pada lingkup sekolah Anda.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true });
}
