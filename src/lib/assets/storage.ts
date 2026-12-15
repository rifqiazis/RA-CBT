import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SCHOOL_A, INITIAL_TEACHERS } from '@/lib/store';
import type { QuestionAsset, QuestionAssetPlacement } from '@/lib/types';
import { appendRuntimeAuditLog, getRuntimeStore } from '@/lib/server/runtimeStore';

const SIGNING_SECRET_FALLBACK = 'ra-cbt-dev-ephemeral-signing-secret-change-in-prod';

function getServerSigningSecret(): string {
  return process.env.RA_CBT_OFFLINE_SIGNING_SECRET || SIGNING_SECRET_FALLBACK;
}

/**
 * Generates a short-lived HMAC-signed URL for delivering a private question image
 * only to authorized staff or active exam candidates without exposing service_role keys.
 */
export function createSignedQuestionAssetUrl(
  assetId: string,
  schoolId: string,
  ttlSeconds = 3600
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${assetId}:${schoolId}:${exp}`;
  const sig = crypto
    .createHmac('sha256', getServerSigningSecret())
    .update(payload)
    .digest('hex');
  return `/api/questions/assets/${encodeURIComponent(assetId)}?school=${encodeURIComponent(schoolId)}&exp=${exp}&sig=${sig}`;
}

export function verifySignedQuestionAssetUrl(params: {
  assetId: string;
  schoolId: string;
  expRaw: string | null;
  sigRaw: string | null;
  nowEpochSeconds?: number;
}): boolean {
  if (!params.expRaw || !params.sigRaw) return false;
  const exp = Number.parseInt(params.expRaw, 10);
  const now = params.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(exp) || exp < now) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', getServerSigningSecret())
    .update(`${params.assetId}:${params.schoolId}:${exp}`)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.sigRaw, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface VerifiedTeacherAssetActor {
  userId: string;
  name: string;
  role: 'teacher' | 'school_admin';
  schoolId: string;
}

export async function verifySupabaseTeacherAssetAccess(
  supabase: Pick<SupabaseClient, 'auth' | 'from'>,
  requestedSchoolId?: string | null
): Promise<
  | { status: 'authorized'; actor: VerifiedTeacherAssetActor }
  | { status: 'unauthenticated' }
  | { status: 'unauthorized'; reason: string }
> {
  const { data: claimsData, error } = await supabase.auth.getClaims();
  if (error || !claimsData?.claims || typeof claimsData.claims.sub !== 'string') {
    return { status: 'unauthenticated' };
  }

  const userId = claimsData.claims.sub.trim();
  const { data: memberships, error: memErr } = await supabase
    .from('school_memberships')
    .select('school_id, role, status')
    .eq('user_id', userId)
    .eq('status', 'active');

  if (memErr) {
    return {
      status: 'unauthorized',
      reason: 'Gagal memverifikasi keanggotaan staf sekolah.',
    };
  }

  const allowed = (
    (memberships ?? []) as Array<{ school_id: string; role: string; status: string }>
  ).filter((m) => m.role === 'teacher' || m.role === 'school_admin');

  if (allowed.length === 0) {
    return {
      status: 'unauthorized',
      reason: 'Hanya Guru atau Admin Sekolah yang diizinkan mengelola aset gambar soal.',
    };
  }

  const target = requestedSchoolId
    ? allowed.find((m) => m.school_id === requestedSchoolId)
    : allowed[0];

  if (!target) {
    return {
      status: 'unauthorized',
      reason: 'Akses ditolak: Anda tidak berwenang mengunggah gambar ke sekolah lain.',
    };
  }

  return {
    status: 'authorized',
    actor: {
      userId,
      name:
        typeof claimsData.claims.email === 'string'
          ? claimsData.claims.email
          : 'Guru Pengajar',
      role: target.role === 'school_admin' ? 'school_admin' : 'teacher',
      schoolId: target.school_id,
    },
  };
}

export function verifyRuntimeTeacherAssetActor(params: {
  actorId?: string | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  requestedSchoolId?: string | null;
}):
  | { status: 'authorized'; actor: VerifiedTeacherAssetActor }
  | { status: 'unauthenticated' }
  | { status: 'unauthorized'; reason: string } {
  if (!params.actorRole && !params.actorId && !params.actorUsername) {
    return { status: 'unauthenticated' };
  }

  if (
    params.actorRole === 'murid' ||
    params.actorRole === 'student' ||
    params.actorRole === 'proktor' ||
    params.actorRole === 'proctor'
  ) {
    return {
      status: 'unauthorized',
      reason: 'Siswa dan Proktor tidak memiliki izin mengunggah atau mengubah gambar soal.',
    };
  }

  const matched = INITIAL_TEACHERS.find(
    (t) =>
      (params.actorId && t.id === params.actorId) ||
      (params.actorUsername &&
        t.username.toLowerCase() === params.actorUsername.toLowerCase())
  );

  const resolvedRole = matched?.role ?? params.actorRole;
  if (
    resolvedRole !== 'guru' &&
    resolvedRole !== 'teacher' &&
    resolvedRole !== 'admin' &&
    resolvedRole !== 'school_admin'
  ) {
    return {
      status: 'unauthorized',
      reason: 'Peran pengguna tidak diizinkan mengelola aset soal.',
    };
  }

  const schoolId = matched?.schoolId || DEFAULT_SCHOOL_A.id;
  if (params.requestedSchoolId && params.requestedSchoolId !== schoolId) {
    return {
      status: 'unauthorized',
      reason: 'Isolasi tenant: dilarang mengakses aset gambar milik sekolah lain.',
    };
  }

  return {
    status: 'authorized',
    actor: {
      userId: matched?.id || params.actorId || 'teacher-runtime',
      name: matched?.name || 'Guru Pengajar',
      role:
        resolvedRole === 'school_admin' || resolvedRole === 'admin'
          ? 'school_admin'
          : 'teacher',
      schoolId,
    },
  };
}

export function storeRuntimeQuestionAsset(params: {
  asset: Omit<QuestionAsset, 'url'>;
  bytes: Uint8Array;
  actor: VerifiedTeacherAssetActor;
}): QuestionAsset {
  const store = getRuntimeStore();
  const signedUrl = createSignedQuestionAssetUrl(params.asset.id, params.actor.schoolId);
  const fullAsset: QuestionAsset = {
    ...params.asset,
    url: signedUrl,
  };

  store.assets.set(params.asset.id, {
    meta: fullAsset,
    bytes: params.bytes,
  });

  appendRuntimeAuditLog({
    schoolId: params.actor.schoolId,
    sessionId: null,
    actorId: params.actor.userId,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'question_asset.uploaded',
    resourceType: 'question_asset',
    resourceId: params.asset.id,
    metadata: {
      questionId: params.asset.questionId,
      placement: params.asset.placement,
      mimeType: params.asset.mimeType,
      byteSize: params.asset.byteSize,
    },
  });

  return fullAsset;
}

export function updateRuntimeQuestionAssetMeta(params: {
  assetId: string;
  schoolId: string;
  altText?: string;
  caption?: string | null;
  placement?: QuestionAssetPlacement;
  optionId?: string | null;
  displayOrder?: number;
}): QuestionAsset | null {
  const store = getRuntimeStore();
  const record = store.assets.get(params.assetId);
  if (!record || record.meta.schoolId !== params.schoolId) {
    return null;
  }

  if (params.altText !== undefined) record.meta.altText = params.altText.trim();
  if (params.caption !== undefined) {
    record.meta.caption = params.caption ? params.caption.trim() : null;
  }
  if (params.placement !== undefined) record.meta.placement = params.placement;
  if (params.optionId !== undefined) record.meta.optionId = params.optionId;
  if (params.displayOrder !== undefined) record.meta.displayOrder = params.displayOrder;

  record.meta.url = createSignedQuestionAssetUrl(record.meta.id, params.schoolId);
  return { ...record.meta };
}

export function deleteRuntimeQuestionAsset(params: {
  assetId: string;
  schoolId: string;
  actor: VerifiedTeacherAssetActor;
}): boolean {
  const store = getRuntimeStore();
  const record = store.assets.get(params.assetId);
  if (!record || record.meta.schoolId !== params.schoolId) {
    return false;
  }
  store.assets.delete(params.assetId);

  appendRuntimeAuditLog({
    schoolId: params.schoolId,
    sessionId: null,
    actorId: params.actor.userId,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'question_asset.deleted',
    resourceType: 'question_asset',
    resourceId: params.assetId,
    metadata: { storagePath: record.meta.storagePath },
  });

  return true;
}
