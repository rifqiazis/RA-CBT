import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { validateQuestionImageBytes } from '@/lib/assets/validation';
import {
  storeRuntimeQuestionAsset,
  verifyRuntimeTeacherAssetActor,
  verifySupabaseTeacherAssetAccess,
  type VerifiedTeacherAssetActor,
} from '@/lib/assets/storage';
import type { QuestionAssetPlacement } from '@/lib/types';

async function resolveTeacherActor(
  req: Request,
  requestedSchoolId?: string | null
): Promise<
  | { ok: true; actor: VerifiedTeacherAssetActor }
  | { ok: false; status: number; message: string }
> {
  const env = tryGetSupabasePublicEnv();
  if (env.ok) {
    try {
      const supabase = await createClient();
      const supa = await verifySupabaseTeacherAssetAccess(supabase, requestedSchoolId);
      if (supa.status === 'authorized') {
        return { ok: true, actor: supa.actor };
      }
      if (supa.status === 'unauthorized') {
        return { ok: false, status: 403, message: supa.reason };
      }
    } catch {
      // Fallback to local/hybrid staff verification
    }
  }

  const cookieStore = await cookies();
  const cookieRole = cookieStore.get('cbt_role')?.value ?? null;

  const check = verifyRuntimeTeacherAssetActor({
    actorId: req.headers.get('x-cbt-actor-id'),
    actorUsername: req.headers.get('x-cbt-actor-username'),
    actorRole: req.headers.get('x-cbt-actor-role') || cookieRole,
    requestedSchoolId,
  });

  if (check.status === 'unauthenticated') {
    return { ok: false, status: 401, message: 'Autentikasi pengajar diperlukan.' };
  }

  if (check.status === 'unauthorized') {
    return { ok: false, status: 403, message: check.reason };
  }

  return { ok: true, actor: check.actor };
}

const VALID_PLACEMENTS: readonly QuestionAssetPlacement[] = [
  'above_prompt',
  'below_prompt',
  'inline_prompt',
  'option',
];

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const requestedSchoolId = formData.get('schoolId');
    const auth = await resolveTeacherActor(
      req,
      typeof requestedSchoolId === 'string' ? requestedSchoolId : null
    );

    if (!auth.ok) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof Blob)) {
      return NextResponse.json(
        { success: false, message: 'Berkas gambar wajib disertakan.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const validation = await validateQuestionImageBytes({
      bytes,
      declaredMimeType: fileEntry.type || null,
    });

    if (!validation.ok) {
      return NextResponse.json(
        { success: false, message: validation.error },
        { status: 400 }
      );
    }

    const questionId = String(formData.get('questionId') ?? '').trim() || `q_${Date.now()}`;
    const rawPlacement = String(formData.get('placement') ?? 'below_prompt');
    const placement: QuestionAssetPlacement = (
      VALID_PLACEMENTS as readonly string[]
    ).includes(rawPlacement)
      ? (rawPlacement as QuestionAssetPlacement)
      : 'below_prompt';

    const rawOptionId = String(formData.get('optionId') ?? '').trim();
    const optionId = placement === 'option' && rawOptionId ? rawOptionId : null;
    if (placement === 'option' && !optionId) {
      return NextResponse.json(
        {
          success: false,
          message: 'Pilih opsi jawaban (A/B/C/D) yang akan dilampiri gambar.',
        },
        { status: 400 }
      );
    }

    const altText =
      String(formData.get('altText') ?? '').trim() || 'Ilustrasi pertanyaan ujian';
    const captionRaw = String(formData.get('caption') ?? '').trim();
    const displayOrder = Math.max(
      0,
      Number.parseInt(String(formData.get('displayOrder') ?? '0'), 10) || 0
    );

    const assetId = globalThis.crypto.randomUUID();
    const storagePath = `${auth.actor.schoolId}/${questionId}/${assetId}.${validation.meta.extension}`;
    const fileName =
      'name' in fileEntry && typeof fileEntry.name === 'string'
        ? fileEntry.name
        : `${assetId}.${validation.meta.extension}`;

    let supabaseSignedUrl: string | null = null;
    const env = tryGetSupabasePublicEnv();
    if (env.ok) {
      try {
        const supabase = await createClient();
        const { error: uploadErr } = await supabase.storage
          .from('question-assets')
          .upload(storagePath, bytes, {
            contentType: validation.meta.mimeType,
            upsert: false,
          });

        if (!uploadErr) {
          const { data: signed } = await supabase.storage
            .from('question-assets')
            .createSignedUrl(storagePath, 3600);
          supabaseSignedUrl = signed?.signedUrl ?? null;
        }
      } catch {
        // Continues using authenticated runtime asset delivery endpoint
      }
    }

    const stored = storeRuntimeQuestionAsset({
      asset: {
        id: assetId,
        schoolId: auth.actor.schoolId,
        questionId,
        optionId,
        storageBucket: 'question-assets',
        storagePath,
        fileName,
        mimeType: validation.meta.mimeType,
        byteSize: validation.meta.byteSize,
        width: validation.meta.width,
        height: validation.meta.height,
        sha256Checksum: validation.meta.sha256Checksum,
        altText,
        caption: captionRaw || null,
        placement,
        displayOrder,
        createdAt: new Date().toISOString(),
      },
      bytes,
      actor: auth.actor,
    });

    return NextResponse.json({
      success: true,
      data: {
        ...stored,
        url: supabaseSignedUrl || stored.url,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'Gagal memproses unggahan gambar soal.' },
      { status: 500 }
    );
  }
}
